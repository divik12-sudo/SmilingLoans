import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['customer', 'employee', 'coadmin', 'admin']);
  if (!actor) return;

  const db = supabaseAdmin();

  // GET — fetch own profile (customer) or any customer (admin/employee)
  if (req.method === 'GET') {
    const { id } = req.query;
    const targetId = actor.role === 'customer' ? actor.sub : (id || actor.sub);

    if (actor.role === 'customer' && targetId !== actor.sub) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { data, error } = await db
      .from('customers')
      .select('id, name, phone, email, city, consent_given, consent_at, created_at')
      .eq('id', targetId)
      .single();

    if (error) return res.status(404).json({ error: 'Customer not found' });
    return res.status(200).json(data);
  }

  // PATCH — update customer profile
  if (req.method === 'PATCH') {
    const { id, name, email, city } = req.body;
    const targetId = actor.role === 'customer' ? actor.sub : (id || actor.sub);

    if (actor.role === 'customer' && targetId !== actor.sub) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updates = { updated_at: new Date().toISOString() };
    if (name  !== undefined) updates.name  = name.trim();
    if (email !== undefined) updates.email = email.trim();
    if (city  !== undefined) updates.city  = city.trim();

    // Basic email validation
    if (updates.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const { error } = await db.from('customers').update(updates).eq('id', targetId);
    if (error) return res.status(500).json({ error: error.message });

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
