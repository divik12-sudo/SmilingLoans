import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { forceLogout, forceLogoutAll } from '../../../lib/auth';
import { log } from '../../../lib/audit';
import { clearConfigCache } from '../../../lib/notifications';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  const { action } = req.query;

  // ═══════════════════════════════════════════════════════════
  // GET /api/admin?action=sessions
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET' && action === 'sessions') {
    const { data } = await db
      .from('active_sessions')
      .select('*')
      .eq('is_force_logout', false)
      .gt('expires_at', new Date().toISOString())
      .order('last_active_at', { ascending: false });
    return res.status(200).json(data || []);
  }

  // ═══════════════════════════════════════════════════════════
  // GET /api/admin?action=analytics
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET' && action === 'analytics') {
    const [
      { count: totalCases },
      { count: activeCases },
      { count: disbursed },
      { count: lost },
      stageData,
      { count: totalCustomers },
      recentCases,
    ] = await Promise.all([
      db.from('cases').select('id', { count: 'exact' }),
      db.from('cases').select('id', { count: 'exact' }).eq('is_archived', false).eq('is_lost', false),
      db.from('cases').select('id', { count: 'exact' }).eq('stage', 'disbursed'),
      db.from('cases').select('id', { count: 'exact' }).eq('is_lost', true),
      db.from('cases').select('stage').eq('is_archived', false),
      db.from('customers').select('id', { count: 'exact' }),
      db.from('cases').select('created_at, stage').order('created_at', { ascending: false }).limit(30),
    ]);

    // Group by stage
    const bystage = {};
    (stageData.data || []).forEach((c) => {
      bystage[c.stage] = (bystage[c.stage] || 0) + 1;
    });

    // Cases per day (last 30 days)
    const dailyCounts = {};
    (recentCases.data || []).forEach((c) => {
      const day = c.created_at.split('T')[0];
      dailyCounts[day] = (dailyCounts[day] || 0) + 1;
    });

    return res.status(200).json({
      summary: { totalCases, activeCases, disbursed, lost, totalCustomers },
      byStage: bystage,
      dailyCases: dailyCounts,
    });
  }

  // ═══════════════════════════════════════════════════════════
  // GET /api/admin?action=audit
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET' && action === 'audit') {
    const { case_id, user_id, from_date, to_date, page = '1' } = req.query;
    const pageNum = Math.max(1, parseInt(page));
    const pageSize = 50;
    const from = (pageNum - 1) * pageSize;

    let query = db
      .from('audit_log')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);

    if (case_id)   query = query.eq('case_id', case_id);
    if (user_id)   query = query.eq('performed_by_id', user_id);
    if (from_date) query = query.gte('created_at', from_date);
    if (to_date)   query = query.lte('created_at', to_date);

    const { data, count } = await query;
    return res.status(200).json({ entries: data, total: count, page: pageNum, pages: Math.ceil((count || 0) / pageSize) });
  }

  // ═══════════════════════════════════════════════════════════
  // GET /api/admin?action=config — fetch system config
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET' && action === 'config') {
    const { data } = await db
      .from('system_config')
      .select('config_key, config_value, description, is_encrypted, last_rotated_at')
      .order('config_key');

    // Mask encrypted values (Phase 4 SECRETS-3)
    const safe = (data || []).map((row) => ({
      ...row,
      config_value: row.is_encrypted ? '••••••••' : row.config_value,
    }));

    return res.status(200).json(safe);
  }

  // ═══════════════════════════════════════════════════════════
  // POST /api/admin?action=force-logout
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST' && action === 'force-logout') {
    const { jti, user_id, user_role, expires_at } = req.body;

    if (user_id && user_role) {
      await forceLogoutAll(user_id, user_role);
    } else if (jti) {
      await forceLogout(jti, expires_at);
    } else {
      return res.status(400).json({ error: 'Provide jti or user_id+user_role' });
    }

    await log({
      action: 'session_force_logout',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { jti, user_id, user_role },
      ipAddress: ip,
    });

    return res.status(200).json({ success: true });
  }

  // ═══════════════════════════════════════════════════════════
  // POST /api/admin?action=update-config
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST' && action === 'update-config') {
    const { config_key, config_value } = req.body;
    if (!config_key) return res.status(400).json({ error: 'config_key required' });

    // Phase 4 SECRETS-2: Prevent storing raw keys in plaintext flagged fields
    const sensitiveKeys = ['msg91_api_key', 'whatsapp_access_token', 'supabase_service_role_key', 'google_service_account_json'];
    const isEncrypted = sensitiveKeys.includes(config_key);

    await db.from('system_config').update({
      config_value: config_value ?? null,
      is_encrypted: isEncrypted,
      last_rotated_at: new Date().toISOString(),
      last_updated_by: actor.name,
      updated_at: new Date().toISOString(),
    }).eq('config_key', config_key);

    // Clear in-memory config cache so it reloads fresh
    clearConfigCache();

    await log({
      action: 'settings_changed',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { config_key, rotated: true },
      ipAddress: ip,
      notes: `Config key "${config_key}" updated`,
    });

    return res.status(200).json({ success: true });
  }

  // ═══════════════════════════════════════════════════════════
  // POST /api/admin?action=add-user  (employee/docboy/coadmin)
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST' && action === 'add-user') {
    const { role, name, phone, designation } = req.body;
    const cleanPhone = phone?.replace(/^(\+91|91)/, '');

    if (!role || !name || !cleanPhone) return res.status(400).json({ error: 'role, name, phone required' });
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) return res.status(400).json({ error: 'Invalid phone number' });

    const tableMap = { employee: 'employees', docboy: 'doc_boys', coadmin: 'co_admins' };
    const table = tableMap[role];
    if (!table) return res.status(400).json({ error: 'Invalid role' });

    const { data, error } = await db
      .from(table)
      .insert({ name: name.trim(), phone: cleanPhone, designation: designation?.trim(), added_by: actor.name })
      .select().single();

    if (error?.code === '23505') return res.status(409).json({ error: 'Phone already registered' });
    if (error) return res.status(500).json({ error: error.message });

    await log({
      action: 'employee_added',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { role, name, phone: cleanPhone },
      ipAddress: ip,
    });

    return res.status(201).json(data);
  }

  // ═══════════════════════════════════════════════════════════
  // GET /api/admin?action=all-users
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET' && action === 'all-users') {
    const [emps, docboys, coadmins, admins] = await Promise.all([
      db.from('employees').select('id, name, phone, designation, is_active, created_at'),
      db.from('doc_boys').select('id, name, phone, is_active, created_at'),
      db.from('co_admins').select('id, name, phone, is_active, created_at'),
      db.from('admins').select('id, name, phone, is_active, created_at'),
    ]);
    return res.status(200).json({
      employees: emps.data || [],
      docboys: docboys.data || [],
      coadmins: coadmins.data || [],
      admins: admins.data || [],
    });
  }

  return res.status(405).json({ error: 'Method not allowed or unknown action' });
}
