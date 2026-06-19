import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const db = supabaseAdmin();

  // GET is available to all authenticated users (for rendering)
  if (req.method === 'GET') {
    const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin']);
    if (!actor) return;

    const { data, error } = await db
      .from('notification_templates')
      .select('*')
      .order('template_key');

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  // All mutations: admin only
  const actor = await requireAuth(req, res, ['admin']);
  if (!actor) return;

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // PATCH — update a template body / toggle active
  if (req.method === 'PATCH') {
    const { template_key, body, is_active, channel } = req.body;
    if (!template_key) return res.status(400).json({ error: 'template_key required' });

    const updates = { updated_at: new Date().toISOString() };
    if (body !== undefined)      updates.body      = body;
    if (is_active !== undefined) updates.is_active = is_active;
    if (channel !== undefined)   updates.channel   = channel;

    const { data: before } = await db
      .from('notification_templates')
      .select('body')
      .eq('template_key', template_key)
      .single();

    await db.from('notification_templates').update(updates).eq('template_key', template_key);

    await log({
      action: 'settings_changed',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      beforeState: { body: before?.body },
      afterState: { template_key, ...updates },
      ipAddress: ip,
      notes: `Notification template "${template_key}" updated`,
    });

    return res.status(200).json({ success: true });
  }

  // POST — send a manual notification to a customer
  if (req.method === 'POST') {
    const { case_id, customer_id, template_key, channel = 'both', vars = {} } = req.body;
    if (!template_key) return res.status(400).json({ error: 'template_key required' });

    const { notifyCustomer } = await import('../../../lib/notifications');
    let phone;

    if (customer_id) {
      const { data: cust } = await db.from('customers').select('phone').eq('id', customer_id).single();
      phone = cust?.phone;
    } else if (case_id) {
      const { data: c } = await db.from('cases').select('customers(phone)').eq('id', case_id).single();
      phone = c?.customers?.phone;
    }

    if (!phone) return res.status(400).json({ error: 'Could not resolve customer phone' });

    const result = await notifyCustomer({ phone, templateKey: template_key, vars, channel, caseId: case_id, customerId: customer_id });

    await log({
      caseId: case_id,
      action: 'notification_sent',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { template_key, channel, phone },
      ipAddress: ip,
    });

    return res.status(200).json({ success: true, result });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
