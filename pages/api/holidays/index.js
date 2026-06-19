import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin','coadmin','employee','docboy']);
  if (!actor) return;
  const db = supabaseAdmin();

  if (req.method === 'GET') {
    const { person_type, person_id, from_date, to_date } = req.query;
    let q = db.from('holiday_schedules').select('*').order('unavailable_date');
    if (actor.role === 'employee') q = q.eq('person_type','employee').eq('person_id', actor.sub);
    else if (actor.role === 'docboy') q = q.eq('person_type','docboy').eq('person_id', actor.sub);
    else { if(person_type) q=q.eq('person_type',person_type); if(person_id) q=q.eq('person_id',person_id); }
    if (from_date) q = q.gte('unavailable_date', from_date);
    if (to_date)   q = q.lte('unavailable_date', to_date);
    const { data, error } = await q;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  if (req.method === 'POST') {
    const { person_type, person_id, unavailable_date, reason } = req.body;
    const pType = actor.role==='employee'?'employee':actor.role==='docboy'?'docboy':person_type;
    const pId   = ['employee','docboy'].includes(actor.role)?actor.sub:person_id;
    if (!pType||!pId||!unavailable_date) return res.status(400).json({ error:'person_type, person_id and unavailable_date required' });
    if (unavailable_date < new Date().toISOString().split('T')[0]) return res.status(400).json({ error:'Cannot mark past dates' });
    const { data, error } = await db.from('holiday_schedules').insert({ person_type:pType, person_id:pId, unavailable_date, reason:reason?.trim()||null, created_by:actor.sub }).select().single();
    if (error?.code==='23505') return res.status(409).json({ error:'Date already marked' });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  if (req.method === 'DELETE') {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error:'id required' });
    let q = db.from('holiday_schedules').delete().eq('id', id);
    if (['employee','docboy'].includes(actor.role)) q = q.eq('person_id', actor.sub);
    await q;
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error:'Method not allowed' });
}
