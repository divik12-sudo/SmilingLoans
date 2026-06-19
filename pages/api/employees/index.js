import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin', 'coadmin']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  if (req.method === 'GET') {
    const { active_only = 'true' } = req.query;
    let query = db.from('employees').select('id, name, phone, designation, is_active, created_at');
    if (active_only === 'true') query = query.eq('is_active', true);
    query = query.order('name');

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    // Attach active case count for admin view
    if (actor.role === 'admin' && data) {
      const withCounts = await Promise.all(
        data.map(async (emp) => {
          const { count } = await db
            .from('cases')
            .select('id', { count: 'exact' })
            .eq('assigned_employee_id', emp.id)
            .eq('is_archived', false)
            .eq('is_lost', false);
          return { ...emp, active_cases: count || 0 };
        })
      );
      return res.status(200).json(withCounts);
    }

    return res.status(200).json(data);
  }

  // Only admin can create/update/delete employees
  if (!['admin'].includes(actor.role)) {
    return res.status(403).json({ error: 'Only admin can manage employees' });
  }

  if (req.method === 'POST') {
    const { name, phone, designation } = req.body;
    if (!name || !phone) return res.status(400).json({ error: 'Name and phone required' });

    const cleanPhone = phone.replace(/^(\+91|91)/, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({ error: 'Invalid phone number' });
    }

    const { data, error } = await db
      .from('employees')
      .insert({ name: name.trim(), phone: cleanPhone, designation: designation?.trim(), added_by: actor.name })
      .select()
      .single();

    if (error?.code === '23505') return res.status(409).json({ error: 'Phone number already registered' });
    if (error) return res.status(500).json({ error: error.message });

    await log({
      action: 'employee_added',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { name, phone: cleanPhone, designation },
      ipAddress: ip,
    });

    return res.status(201).json(data);
  }

  if (req.method === 'PATCH') {
    const { id, name, phone, designation, is_active } = req.body;
    if (!id) return res.status(400).json({ error: 'ID required' });

    const updates = {};
    if (name !== undefined)       updates.name = name.trim();
    if (phone !== undefined)      updates.phone = phone.replace(/^(\+91|91)/, '');
    if (designation !== undefined) updates.designation = designation.trim();
    if (is_active !== undefined)  updates.is_active = is_active;

    const { data: before } = await db.from('employees').select('*').eq('id', id).single();
    await db.from('employees').update(updates).eq('id', id);

    const action = is_active === false ? 'employee_removed' : 'employee_added';
    await log({
      action,
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      beforeState: before,
      afterState: updates,
      ipAddress: ip,
    });

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
