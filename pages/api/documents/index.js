import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

// Standard document templates per loan type
const DOC_TEMPLATES = {
  default: [
    'Aadhaar Card (Front & Back)',
    'PAN Card',
    'Last 3 months salary slips',
    'Last 6 months bank statements',
    'Form 16 (last 2 years)',
    'Appointment / Employment letter',
    'Passport size photo (2 copies)',
  ],
  self_employed: [
    'Aadhaar Card (Front & Back)',
    'PAN Card',
    'ITR with computation (last 2 years)',
    'CA-certified P&L and Balance Sheet (last 2 years)',
    'Last 12 months bank statements (savings + current)',
    'Business registration / GST certificate',
    'Passport size photo (2 copies)',
    'Office address proof',
  ],
  property_documents: [
    'Agreement to Sale / Allotment Letter',
    'Title Deed / Sale Deed (previous chain)',
    'Approved Building Plan',
    'Property tax receipts (last 3 years)',
    'Encumbrance Certificate',
    'Possession Letter (if ready property)',
    'NOC from society / builder',
  ],
};

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin', 'customer']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // ═══════════════════════════════════════════════════════════
  // GET /api/documents?case_id=xxx
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET') {
    const { case_id } = req.query;
    if (!case_id) return res.status(400).json({ error: 'case_id required' });

    // Customer: verify it's their case
    if (actor.role === 'customer') {
      const { data: c } = await db.from('cases').select('customer_id').eq('id', case_id).single();
      if (!c || c.customer_id !== actor.sub) return res.status(403).json({ error: 'Access denied' });
    }

    const { data, error } = await db
      .from('document_checklist')
      .select('*')
      .eq('case_id', case_id)
      .order('created_at');

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  // ═══════════════════════════════════════════════════════════
  // POST — Initialise checklist from template or add doc
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST') {
    if (!['employee', 'coadmin', 'admin'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { case_id, action, document_name, employment_type, include_property_docs } = req.body;
    if (!case_id) return res.status(400).json({ error: 'case_id required' });

    // Initialise from template
    if (action === 'init_template') {
      const key = employment_type === 'self_employed' ? 'self_employed' : 'default';
      const docs = [...DOC_TEMPLATES[key]];
      if (include_property_docs) docs.push(...DOC_TEMPLATES.property_documents);

      const inserts = docs.map((name) => ({ case_id, document_name: name, status: 'pending' }));
      const { error } = await db.from('document_checklist').insert(inserts);
      if (error) return res.status(500).json({ error: error.message });

      await db.from('cases').update({
        stage: 'details_collection',
        last_activity_at: new Date().toISOString(),
      }).eq('id', case_id).eq('stage', 'advisor_assigned');

      return res.status(201).json({ created: inserts.length });
    }

    // Add a single custom document
    if (!document_name?.trim()) return res.status(400).json({ error: 'document_name required' });
    const { data, error } = await db.from('document_checklist')
      .insert({ case_id, document_name: document_name.trim(), status: 'pending' })
      .select().single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  // ═══════════════════════════════════════════════════════════
  // PATCH — Update document status (review / accept / reject)
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'PATCH') {
    if (!['employee', 'coadmin', 'admin'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { doc_id, status, rejection_reason } = req.body;
    if (!doc_id || !status) return res.status(400).json({ error: 'doc_id and status required' });

    const validStatuses = ['pending', 'under_review', 'accepted', 'rejected'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const { data: existing } = await db.from('document_checklist').select('case_id').eq('id', doc_id).single();

    await db.from('document_checklist').update({
      status,
      rejection_reason: status === 'rejected' ? (rejection_reason || 'Document unclear') : null,
      updated_by: actor.sub,
      updated_at: new Date().toISOString(),
    }).eq('id', doc_id);

    // Update case last activity
    if (existing?.case_id) {
      await db.from('cases').update({ last_activity_at: new Date().toISOString() }).eq('id', existing.case_id);
    }

    await log({
      caseId: existing?.case_id,
      action: 'details_updated',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { doc_id, status, rejection_reason },
      ipAddress: ip,
    });

    return res.status(200).json({ success: true });
  }

  // ═══════════════════════════════════════════════════════════
  // DELETE — Remove a document from checklist
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'DELETE') {
    if (!['admin', 'coadmin'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { doc_id } = req.body;
    if (!doc_id) return res.status(400).json({ error: 'doc_id required' });
    await db.from('document_checklist').delete().eq('id', doc_id);
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
