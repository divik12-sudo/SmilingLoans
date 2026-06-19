import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';
import { transitionStage, markCaseLost } from '../../../lib/cases';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin', 'customer']);
  if (!actor) return;

  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Case ID required' });

  const db = supabaseAdmin();

  // ═══════════════════════════════════════════════════════════
  // GET /api/cases/[id] — fetch case details
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET') {
    const { data: caseData, error } = await db
      .from('cases')
      .select(`
        *,
        customers(id, name, phone, email, city),
        employees:assigned_employee_id(id, name, phone),
        doc_boys:assigned_docboy_id(id, name, phone),
        case_details(*),
        bank_offers(id, bank_name, interest_rate, max_loan_amount, tenure_months, processing_fee, special_conditions, status, created_at),
        document_checklist(id, document_name, status, rejection_reason, updated_at),
        collection_tasks(id, collection_address, collection_date, time_slot, is_collected, notes, doc_boys:doc_boy_id(name, phone)),
        case_notes(id, note, note_by_role, note_by_name, created_at),
        notifications(id, channel, template_id, status, sent_at)
      `)
      .eq('id', id)
      .single();

    if (error) return res.status(404).json({ error: 'Case not found' });

    // ── Customer can only see their own case ──────────────────
    if (actor.role === 'customer' && caseData.customer_id !== actor.sub) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // ── Employee can only see their assigned case ─────────────
    if (actor.role === 'employee' && caseData.assigned_employee_id !== actor.sub) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // ── Strip internal notes from customer view ───────────────
    if (actor.role === 'customer') {
      delete caseData.case_notes;
      delete caseData.collection_tasks;
    }

    return res.status(200).json(caseData);
  }

  // ═══════════════════════════════════════════════════════════
  // PATCH /api/cases/[id] — update case (stage, details, assign, notes, lost)
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'PATCH') {
    if (actor.role === 'customer') return res.status(403).json({ error: 'Forbidden' });

    const { action, payload } = req.body;

    // ── Fetch current state for audit log ─────────────────────
    const { data: existing } = await db.from('cases').select('*').eq('id', id).single();
    if (!existing) return res.status(404).json({ error: 'Case not found' });

    // ── Employee guard: only their own cases ──────────────────
    if (actor.role === 'employee' && existing.assigned_employee_id !== actor.sub) {
      return res.status(403).json({ error: 'Not your case' });
    }

    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

    switch (action) {

      case 'change_stage': {
        const result = await transitionStage(id, payload.stage, actor);
        if (result.error) return res.status(400).json({ error: result.error });
        return res.status(200).json({ success: true, stage: payload.stage });
      }

      case 'update_details': {
        // Upsert case_details
        const { data: existingDetails } = await db
          .from('case_details')
          .select('id')
          .eq('case_id', id)
          .single();

        if (existingDetails) {
          await db.from('case_details').update({
            ...payload,
            collected_by_employee_id: actor.sub,
            collected_at: new Date().toISOString(),
          }).eq('case_id', id);
        } else {
          await db.from('case_details').insert({
            case_id: id,
            ...payload,
            collected_by_employee_id: actor.sub,
            collected_at: new Date().toISOString(),
          });
        }

        // Elevate to hot_lead if employment + income filled
        if (payload.employment_type && payload.monthly_income) {
          await db.from('cases').update({
            stage: 'hot_lead',
            last_activity_at: new Date().toISOString(),
          }).eq('id', id).eq('stage', 'details_collection');
        }

        await log({
          caseId: id,
          action: 'details_updated',
          performedByRole: actor.role,
          performedById: actor.sub,
          performedByName: actor.name,
          afterState: payload,
          ipAddress: ip,
        });
        return res.status(200).json({ success: true });
      }

      case 'reassign': {
        if (!['admin', 'coadmin'].includes(actor.role)) {
          return res.status(403).json({ error: 'Only admin/coadmin can reassign cases' });
        }
        await db.from('cases').update({
          assigned_employee_id: payload.employee_id || null,
          assigned_docboy_id: payload.docboy_id || null,
          last_activity_at: new Date().toISOString(),
        }).eq('id', id);

        await log({
          caseId: id,
          action: 'case_reassigned',
          performedByRole: actor.role,
          performedById: actor.sub,
          performedByName: actor.name,
          beforeState: { employee: existing.assigned_employee_id },
          afterState: { employee: payload.employee_id },
          ipAddress: ip,
        });
        return res.status(200).json({ success: true });
      }

      case 'add_note': {
        if (!payload.note?.trim()) return res.status(400).json({ error: 'Note cannot be empty' });
        await db.from('case_notes').insert({
          case_id: id,
          note: payload.note.trim(),
          note_by_role: actor.role,
          note_by_id: actor.sub,
          note_by_name: actor.name,
        });
        await db.from('cases').update({ last_activity_at: new Date().toISOString() }).eq('id', id);
        return res.status(200).json({ success: true });
      }

      case 'mark_lost': {
        if (!payload.reason) return res.status(400).json({ error: 'Reason required' });
        const result = await markCaseLost(id, payload.reason, payload.reason_text, actor);
        return res.status(200).json(result);
      }

      case 'restore': {
        if (!['admin'].includes(actor.role)) {
          return res.status(403).json({ error: 'Only admin can restore archived cases' });
        }
        await db.from('cases').update({ is_archived: false, last_activity_at: new Date().toISOString() }).eq('id', id);
        await db.from('archived_cases').update({
          restored_at: new Date().toISOString(),
          restored_by: actor.sub,
        }).eq('case_id', id);

        await log({
          caseId: id,
          action: 'case_restored',
          performedByRole: actor.role,
          performedById: actor.sub,
          performedByName: actor.name,
          ipAddress: ip,
        });
        return res.status(200).json({ success: true });
      }

      case 'update_priority': {
        if (!['admin', 'coadmin', 'employee'].includes(actor.role)) {
          return res.status(403).json({ error: 'Forbidden' });
        }
        await db.from('cases').update({ priority: payload.priority }).eq('id', id);
        return res.status(200).json({ success: true });
      }

      default:
        return res.status(400).json({ error: `Unknown action: ${action}` });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
