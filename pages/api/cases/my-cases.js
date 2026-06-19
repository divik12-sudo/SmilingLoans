import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['customer']);
  if (!actor) return;

  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const db = supabaseAdmin();

  // Get all cases for this customer (active first, then disbursed, then archived)
  const { data: cases, error } = await db
    .from('cases')
    .select(`
      id, case_number, stage, priority, loan_type, loan_amount_required,
      is_lost, is_archived, last_activity_at, created_at,
      bank_offers(id, bank_name, interest_rate, max_loan_amount, tenure_months, processing_fee, special_conditions, status),
      document_checklist(id, document_name, status, rejection_reason),
      notifications(id, channel, template_id, status, sent_at)
    `)
    .eq('customer_id', actor.sub)
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  // Only expose bank offers that have been shared
  const sanitized = (cases || []).map((c) => ({
    ...c,
    bank_offers: (c.bank_offers || []).filter((o) => ['shared', 'selected'].includes(o.status)),
  }));

  return res.status(200).json(sanitized);
}
