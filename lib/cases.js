import supabaseAdmin from './supabase';
import { log } from './audit';
import { notifyEmployee, notifyCustomer } from './notifications';

// ─── Auto-assign case to next available employee ─────────────
export async function autoAssignEmployee(caseId) {
  const db = supabaseAdmin();

  // Get all active employees sorted by fewest active cases (round-robin)
  const { data: employees } = await db
    .from('employees')
    .select('id, name, phone')
    .eq('is_active', true);

  if (!employees?.length) return null;

  // Count active cases per employee
  const caseCounts = await Promise.all(
    employees.map(async (emp) => {
      const { count } = await db
        .from('cases')
        .select('id', { count: 'exact' })
        .eq('assigned_employee_id', emp.id)
        .eq('is_archived', false)
        .eq('is_lost', false)
        .neq('stage', 'disbursed');
      return { ...emp, caseCount: count || 0 };
    })
  );

  // Pick employee with fewest cases
  caseCounts.sort((a, b) => a.caseCount - b.caseCount);
  const chosen = caseCounts[0];

  // Assign
  await db
    .from('cases')
    .update({ assigned_employee_id: chosen.id, stage: 'advisor_assigned', last_activity_at: new Date().toISOString() })
    .eq('id', caseId);

  // Notify the employee
  const { data: caseRow } = await db
    .from('cases')
    .select('*, customers(name, phone), case_details(monthly_income)')
    .eq('id', caseId)
    .single();

  if (caseRow && chosen.phone) {
    await notifyEmployee({
      employeePhone: chosen.phone,
      templateKey: 'emp_new_case',
      vars: {
        customer_name: caseRow.customers?.name || 'New Lead',
        phone: caseRow.customers?.phone || '',
        loan_type: caseRow.loan_type || 'home_loan',
        amount: caseRow.loan_amount_required
          ? `₹${(caseRow.loan_amount_required / 100000).toFixed(0)}L`
          : 'TBD',
      },
    });
  }

  return chosen;
}

// ─── Stage transition with audit log ────────────────────────
export async function transitionStage(caseId, newStage, actor) {
  const db = supabaseAdmin();

  const { data: existing } = await db
    .from('cases')
    .select('stage, customer_id, customers(name, phone)')
    .eq('id', caseId)
    .single();

  if (!existing) return { error: 'Case not found' };

  await db.from('cases').update({
    stage: newStage,
    last_activity_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', caseId);

  await log({
    caseId,
    action: 'stage_changed',
    performedByRole: actor.role,
    performedById: actor.sub,
    performedByName: actor.name,
    beforeState: { stage: existing.stage },
    afterState: { stage: newStage },
  });

  // Send customer notification on key stage changes
  const notifyStages = {
    advisor_assigned: 'advisor_assigned',
    offers_ready: 'bank_offers_ready',
    doc_collection_scheduled: 'doc_collection_scheduled',
    docs_collected: 'docs_collected',
    sanctioned: 'loan_sanctioned',
    disbursed: 'loan_disbursed',
  };

  const templateKey = notifyStages[newStage];
  if (templateKey && existing.customers?.phone) {
    await notifyCustomer({
      phone: existing.customers.phone,
      templateKey,
      vars: {
        name: existing.customers.name || '',
        loan_type: 'home loan',
        amount: '',
        bank_name: '',
      },
      caseId,
      customerId: existing.customer_id,
    });
  }

  return { success: true };
}

// ─── Mark case as lost ───────────────────────────────────────
export async function markCaseLost(caseId, reason, reasonText, actor) {
  const db = supabaseAdmin();

  const { data: existing } = await db
    .from('cases')
    .select('stage')
    .eq('id', caseId)
    .single();

  await db.from('cases').update({
    is_lost: true,
    stage: 'lost',
    last_activity_at: new Date().toISOString(),
  }).eq('id', caseId);

  await db.from('lost_leads').insert({
    case_id: caseId,
    reason,
    reason_text: reasonText,
    marked_by_id: actor.sub,
    marked_by: actor.name,
  });

  await log({
    caseId,
    action: 'lost_lead_marked',
    performedByRole: actor.role,
    performedById: actor.sub,
    performedByName: actor.name,
    beforeState: { stage: existing?.stage },
    afterState: { stage: 'lost', reason },
    notes: reasonText,
  });

  return { success: true };
}

// ─── Run archival job (called by cron) ──────────────────────
export async function archiveInactiveCases() {
  const db = supabaseAdmin();
  const { data: config } = await db
    .from('system_config')
    .select('config_value')
    .eq('config_key', 'archive_after_days')
    .single();

  const days = parseInt(config?.config_value || '180');
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const { data: toArchive } = await db
    .from('cases')
    .select('id')
    .eq('is_archived', false)
    .eq('is_lost', false)
    .neq('stage', 'disbursed')
    .lt('last_activity_at', cutoff);

  if (!toArchive?.length) return { archived: 0 };

  const ids = toArchive.map((c) => c.id);

  await db.from('cases').update({ is_archived: true }).in('id', ids);
  await db.from('archived_cases').insert(
    ids.map((id) => ({ case_id: id, archived_reason: `${days}_day_inactivity` }))
  );

  await log({
    action: 'case_archived',
    notes: `Archived ${ids.length} inactive cases after ${days} days`,
  });

  return { archived: ids.length };
}

// ─── Calculate priority for a case ──────────────────────────
export async function recalcPriority(caseId) {
  const db = supabaseAdmin();

  const { data: recontact } = await db
    .from('re_contact_requests')
    .select('id')
    .eq('case_id', caseId)
    .eq('is_actioned', false)
    .limit(1);

  if (recontact?.length) {
    await db.from('cases').update({ priority: 'p1' }).eq('id', caseId);
    return 'p1';
  }

  const { data: pendingOffer } = await db
    .from('bank_offers')
    .select('id')
    .eq('case_id', caseId)
    .eq('status', 'shared')
    .limit(1);

  if (pendingOffer?.length) {
    await db.from('cases').update({ priority: 'p2' }).eq('id', caseId);
    return 'p2';
  }

  const { data: caseRow } = await db
    .from('cases')
    .select('last_activity_at')
    .eq('id', caseId)
    .single();

  const daysSince = (Date.now() - new Date(caseRow.last_activity_at).getTime()) / (1000 * 86400);
  const priority = daysSince >= 3 ? 'p3' : 'p4';
  await db.from('cases').update({ priority }).eq('id', caseId);
  return priority;
}

// ─── Sanitize CSV cell (Phase 4 ABUSE-4: CSV injection) ─────
export function sanitizeCsvCell(value) {
  if (!value) return '';
  const str = String(value);
  // Strip formula injection: =, +, -, @, tab, newline at start
  if (/^[=+\-@\t\r\n]/.test(str)) return `'${str}`;
  return str;
}
