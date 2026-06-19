import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['customer', 'employee', 'coadmin', 'admin']);
  if (!actor) return;

  const db = supabaseAdmin();

  // ── GET: fetch customer profile ───────────────────────────
  if (req.method === 'GET') {
    const customerId = actor.role === 'customer' ? actor.sub : req.query.id;
    if (!customerId) return res.status(400).json({ error: 'Customer ID required' });

    const { data, error } = await db
      .from('customers')
      .select('id, name, phone, email, city, consent_given, consent_at, created_at')
      .eq('id', customerId)
      .single();

    if (error) return res.status(404).json({ error: 'Customer not found' });
    return res.status(200).json(data);
  }

  // ── PATCH: update customer profile ────────────────────────
  if (req.method === 'PATCH') {
    const customerId = actor.role === 'customer' ? actor.sub : req.body.id;
    if (!customerId) return res.status(400).json({ error: 'Customer ID required' });

    // Customers can only update their own profile
    if (actor.role === 'customer' && customerId !== actor.sub) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { name, email, city } = req.body;
    const updates = {};
    if (name  !== undefined) updates.name  = name.trim();
    if (email !== undefined) updates.email = email.trim();
    if (city  !== undefined) updates.city  = city.trim();

    if (!Object.keys(updates).length) return res.status(400).json({ error: 'No fields to update' });

    updates.updated_at = new Date().toISOString();

    const { error } = await db.from('customers').update(updates).eq('id', customerId);
    if (error) return res.status(500).json({ error: error.message });

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
