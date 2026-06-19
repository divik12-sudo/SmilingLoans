import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

// Standard document sets per loan type
const DOC_SETS = {
  home_loan: [
    'Aadhaar Card (Front & Back)', 'PAN Card', 'Passport Size Photos (2)',
    'Salary Slips (Last 3 Months)', 'Form 16 (Last 2 Years)',
    'Bank Statements (Last 6 Months)', 'Property Documents / Agreement to Sale',
    'Employer ID Card', 'ITR (Last 2 Years)',
  ],
  lap: [
    'Aadhaar Card', 'PAN Card', 'Property Title Documents', 'Property Tax Receipts',
    'Bank Statements (Last 12 Months)', 'ITR (Last 3 Years)', 'Business Proof / GST',
  ],
  balance_transfer: [
    'Aadhaar Card', 'PAN Card', 'Existing Loan Statement', 'Foreclosure Letter',
    'Property Documents', 'Bank Statements (Last 6 Months)', 'Salary Slips / ITR',
  ],
  nri_home_loan: [
    'Passport Copy (all pages)', 'Visa / Work Permit', 'NRE / NRO Bank Statements (12 Months)',
    'Overseas Employment Contract', 'Salary Slips (Last 3 Months)', 'PAN Card / OCI Card',
    'Property Documents', 'POA Holder Aadhaar + PAN', 'Overseas Address Proof',
  ],
  default: [
    'Aadhaar Card', 'PAN Card', 'Income Proof', 'Bank Statements (Last 6 Months)',
    'Property Documents',
  ],
};

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin', 'customer']);
  if (!actor) return;

  const db = supabaseAdmin();
  const { case_id } = req.query;
  if (!case_id) return res.status(400).json({ error: 'case_id required' });

  // Verify access
  if (actor.role === 'customer') {
    const { data: c } = await db.from('cases').select('customer_id').eq('id', case_id).single();
    if (!c || c.customer_id !== actor.sub) return res.status(403).json({ error: 'Access denied' });
  }
  if (actor.role === 'employee') {
    const { data: c } = await db.from('cases').select('assigned_employee_id').eq('id', case_id).single();
    if (!c || c.assigned_employee_id !== actor.sub) return res.status(403).json({ error: 'Access denied' });
  }

  // ── GET: fetch checklist ──────────────────────────────────
  if (req.method === 'GET') {
    const { data, error } = await db
      .from('document_checklist')
      .select('*')
      .eq('case_id', case_id)
      .order('created_at');
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  if (actor.role === 'customer') return res.status(403).json({ error: 'Customers cannot modify checklist' });

  // ── POST: initialize checklist from loan type ─────────────
  if (req.method === 'POST') {
    const { loan_type, custom_docs } = req.body;

    // Check if already initialized
    const { data: existing } = await db
      .from('document_checklist')
      .select('id')
      .eq('case_id', case_id)
      .limit(1);

    if (existing?.length && !req.body.force) {
      return res.status(409).json({ error: 'Checklist already initialized. Send force:true to reset.' });
    }

    // Delete existing if force reset
    if (req.body.force) {
      await db.from('document_checklist').delete().eq('case_id', case_id);
    }

    const docList = DOC_SETS[loan_type] || DOC_SETS.default;
    const allDocs = [...docList, ...(custom_docs || [])];

    const { data, error } = await db
      .from('document_checklist')
      .insert(allDocs.map(name => ({ case_id, document_name: name, status: 'pending' })))
      .select();

    if (error) return res.status(500).json({ error: error.message });

    await log({
      caseId: case_id,
      action: 'details_updated',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      notes: `Document checklist initialized: ${allDocs.length} documents`,
    });

    return res.status(201).json(data);
  }

  // ── PATCH: update doc status ──────────────────────────────
  if (req.method === 'PATCH') {
    const { doc_id, status, rejection_reason } = req.body;
    if (!doc_id || !status) return res.status(400).json({ error: 'doc_id and status required' });

    const validStatuses = ['pending', 'under_review', 'accepted', 'rejected'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const { error } = await db
      .from('document_checklist')
      .update({ status, rejection_reason: rejection_reason || null, updated_by: actor.sub, updated_at: new Date().toISOString() })
      .eq('id', doc_id)
      .eq('case_id', case_id);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ success: true });
  }

  // ── PUT: add single custom doc ────────────────────────────
  if (req.method === 'PUT') {
    const { document_name } = req.body;
    if (!document_name?.trim()) return res.status(400).json({ error: 'document_name required' });

    const { data, error } = await db
      .from('document_checklist')
      .insert({ case_id, document_name: document_name.trim(), status: 'pending' })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  // ── DELETE: remove a doc from checklist ───────────────────
  if (req.method === 'DELETE') {
    if (!['admin', 'coadmin'].includes(actor.role)) return res.status(403).json({ error: 'Forbidden' });
    const { doc_id } = req.body;
    await db.from('document_checklist').delete().eq('id', doc_id).eq('case_id', case_id);
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
