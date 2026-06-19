import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const db = supabaseAdmin();

  // GET is public (website reads its own content)
  if (req.method === 'GET') {
    const { section } = req.query;
    let query = db.from('website_content').select('section, field_key, field_value, field_type, sort_order, is_active').eq('is_active', true).order('sort_order');
    if (section) query = query.eq('section', section);
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    // Group by section for easy consumption
    const grouped = {};
    (data || []).forEach((row) => {
      if (!grouped[row.section]) grouped[row.section] = {};
      grouped[row.section][row.field_key] = row.field_value;
    });
    return res.status(200).json(section ? (grouped[section] || {}) : grouped);
  }

  // All mutations require admin auth
  const actor = await requireAuth(req, res, ['admin']);
  if (!actor) return;
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // ═══════════════════════════════════════════════════════════
  // PATCH — Update one or many content fields
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'PATCH') {
    const { updates } = req.body;
    // updates: [{ section, field_key, field_value }]
    if (!Array.isArray(updates) || !updates.length) {
      return res.status(400).json({ error: 'updates array required' });
    }

    const results = await Promise.all(
      updates.map(({ section, field_key, field_value }) =>
        db.from('website_content').upsert({
          section, field_key, field_value,
          updated_by: actor.name,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'section,field_key' })
      )
    );

    const failed = results.filter((r) => r.error);
    if (failed.length) return res.status(500).json({ error: 'Some updates failed', details: failed.map((f) => f.error?.message) });

    await log({
      action: 'cms_updated',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { fields: updates.map((u) => `${u.section}.${u.field_key}`) },
      ipAddress: ip,
      notes: `Updated ${updates.length} CMS field(s)`,
    });

    return res.status(200).json({ success: true, updated: updates.length });
  }

  // ═══════════════════════════════════════════════════════════
  // POST — Add new content field
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST') {
    const { section, field_key, field_value, field_type = 'text', sort_order = 0 } = req.body;
    if (!section || !field_key) return res.status(400).json({ error: 'section and field_key required' });

    const { data, error } = await db.from('website_content').insert({
      section, field_key, field_value, field_type, sort_order,
      updated_by: actor.name,
    }).select().single();

    if (error?.code === '23505') return res.status(409).json({ error: 'Field already exists' });
    if (error) return res.status(500).json({ error: error.message });

    await log({ action: 'cms_updated', performedByRole: actor.role, performedById: actor.sub, performedByName: actor.name, afterState: { section, field_key }, ipAddress: ip });
    return res.status(201).json(data);
  }

  // ═══════════════════════════════════════════════════════════
  // DELETE — Remove a content field
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'DELETE') {
    const { section, field_key } = req.body;
    if (!section || !field_key) return res.status(400).json({ error: 'section and field_key required' });
    await db.from('website_content').delete().eq('section', section).eq('field_key', field_key);
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
