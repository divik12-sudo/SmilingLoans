import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';
import { notifyCustomer } from '../../../lib/notifications';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin', 'coadmin', 'employee', 'docboy']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  if (req.method === 'GET') {
    // DocBoy can only get their own profile
    if (actor.role === 'docboy') {
      const { data } = await db.from('doc_boys').select('id, name, phone, is_active').eq('id', actor.sub).single();
      return res.status(200).json(data ? [data] : []);
    }

    const { active_only = 'true' } = req.query;
    let query = db.from('doc_boys').select('id, name, phone, is_active, created_at');
    if (active_only === 'true') query = query.eq('is_active', true);
    query = query.order('name');
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  if (!['admin', 'coadmin'].includes(actor.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  if (req.method === 'POST') {
    const { name, phone } = req.body;
    if (!name || !phone) return res.status(400).json({ error: 'Name and phone required' });
    const cleanPhone = phone.replace(/^(\+91|91)/, '');

    const { data, error } = await db
      .from('doc_boys')
      .insert({ name: name.trim(), phone: cleanPhone, added_by: actor.name })
      .select().single();

    if (error?.code === '23505') return res.status(409).json({ error: 'Phone already registered' });
    if (error) return res.status(500).json({ error: error.message });

    await log({ action: 'docboy_added', performedByRole: actor.role, performedById: actor.sub, performedByName: actor.name, afterState: { name, phone: cleanPhone }, ipAddress: ip });
    return res.status(201).json(data);
  }

  if (req.method === 'PATCH') {
    const { id, is_active, name, phone } = req.body;
    if (!id) return res.status(400).json({ error: 'ID required' });
    const updates = {};
    if (name !== undefined)     updates.name = name.trim();
    if (phone !== undefined)    updates.phone = phone.replace(/^(\+91|91)/, '');
    if (is_active !== undefined) updates.is_active = is_active;

    await db.from('doc_boys').update(updates).eq('id', id);
    const action = is_active === false ? 'docboy_removed' : 'docboy_added';
    await log({ action, performedByRole: actor.role, performedById: actor.sub, performedByName: actor.name, afterState: updates, ipAddress: ip });
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
