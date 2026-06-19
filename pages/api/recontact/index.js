import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin']);
  if (!actor) return;

  const db = supabaseAdmin();

  // GET — list pending re-contact requests
  if (req.method === 'GET') {
    const { actioned = 'false', case_id } = req.query;

    let query = db
      .from('re_contact_requests')
      .select(`
        id, reason, channel, is_actioned, actioned_at, created_at,
        cases(id, case_number, stage, priority, customers(name, phone)),
        customers(id, name, phone)
      `)
      .order('created_at', { ascending: false });

    if (case_id) {
      query = query.eq('case_id', case_id);
    } else {
      query = query.eq('is_actioned', actioned === 'true');
    }

    // Employee: only their cases
    if (actor.role === 'employee') {
      const { data: myIds } = await db
        .from('cases')
        .select('id')
        .eq('assigned_employee_id', actor.sub);
      const ids = (myIds || []).map(c => c.id);
      if (ids.length) query = query.in('case_id', ids);
    }

    const { data, error } = await query.limit(200);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  // PATCH — mark a re-contact request as actioned
  if (req.method === 'PATCH') {
    const { request_id } = req.body;
    if (!request_id) return res.status(400).json({ error: 'request_id required' });

    const { data: req_data } = await db
      .from('re_contact_requests')
      .select('case_id')
      .eq('id', request_id)
      .single();

    await db.from('re_contact_requests').update({
      is_actioned: true,
      actioned_by: actor.sub,
      actioned_at: new Date().toISOString(),
    }).eq('id', request_id);

    // Check if any un-actioned re-contacts remain for this case
    const { count } = await db
      .from('re_contact_requests')
      .select('id', { count: 'exact' })
      .eq('case_id', req_data?.case_id)
      .eq('is_actioned', false);

    // If no more P1 triggers, drop back to calculated priority
    if (count === 0 && req_data?.case_id) {
      const { recalcPriority } = await import('../../../lib/cases');
      await recalcPriority(req_data.case_id);
    }

    await log({
      caseId: req_data?.case_id,
      action: 're_contact_logged',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      notes: `Re-contact request ${request_id} actioned`,
    });

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
