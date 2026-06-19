import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';
import { clearConfigCache } from '../../../lib/notifications';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // ── GET: all templates ────────────────────────────────────
  if (req.method === 'GET') {
    const { data, error } = await db
      .from('notification_templates')
      .select('*')
      .order('template_key');
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data || []);
  }

  // ── PATCH: update a template ──────────────────────────────
  if (req.method === 'PATCH') {
    const { id, body, is_active } = req.body;
    if (!id) return res.status(400).json({ error: 'id required' });

    const updates = { updated_at: new Date().toISOString() };
    if (body      !== undefined) updates.body      = body;
    if (is_active !== undefined) updates.is_active = is_active;

    const { data: before } = await db.from('notification_templates').select('*').eq('id', id).single();
    await db.from('notification_templates').update(updates).eq('id', id);

    // Clear notification cache so new templates load
    clearConfigCache();

    await log({
      action: 'cms_updated',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      beforeState: before,
      afterState: updates,
      ipAddress: ip,
      notes: `Notification template updated: ${before?.template_key}`,
    });

    return res.status(200).json({ success: true });
  }

  // ── POST: add new template ────────────────────────────────
  if (req.method === 'POST') {
    const { template_key, channel, body, variables } = req.body;
    if (!template_key || !body) return res.status(400).json({ error: 'template_key and body required' });

    const { data, error } = await db
      .from('notification_templates')
      .insert({ template_key, channel: channel || 'both', body, variables: variables || [] })
      .select()
      .single();

    if (error?.code === '23505') return res.status(409).json({ error: 'Template key already exists' });
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json(data);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
