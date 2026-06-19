import supabaseAdmin from '../../../lib/supabase';
import { archiveInactiveCases, recalcPriority } from '../../../lib/cases';
import { notifyCustomer } from '../../../lib/notifications';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const authHeader = req.headers.authorization;
  const isVercelCron = req.headers['x-vercel-cron'] === '1';
  const isSecret = process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`;
  if (!isVercelCron && !isSecret) return res.status(401).json({ error: 'Unauthorised' });

  const db = supabaseAdmin();
  const results = {};

  // 1. Archive inactive cases
  try { results.archival = await archiveInactiveCases(); } catch (e) { results.archival = { error: e.message }; }

  // 2. Doc collection reminders (day before)
  try {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    const { data: tasks } = await db.from('collection_tasks')
      .select('*, cases(customers(name,phone)), doc_boys:doc_boy_id(name,phone)')
      .eq('collection_date', tomorrowStr).eq('is_collected', false).eq('reminder_sent', false);
    let sent = 0;
    for (const t of (tasks || [])) {
      if (t.cases?.customers?.phone) {
        await notifyCustomer({ phone: t.cases.customers.phone, templateKey: 'doc_collection_reminder',
          vars: { doc_boy_name: t.doc_boys?.name || 'our executive', date: tomorrowStr, time_slot: t.time_slot }, caseId: t.case_id });
        await db.from('collection_tasks').update({ reminder_sent: true }).eq('id', t.id);
        sent++;
      }
    }
    results.reminders = { sent };
  } catch (e) { results.reminders = { error: e.message }; }

  // 3. Refresh case priorities
  try {
    const { data: cases } = await db.from('cases').select('id').eq('is_archived', false).eq('is_lost', false).neq('stage', 'disbursed').limit(500);
    for (const c of (cases || [])) await recalcPriority(c.id);
    results.priorities = { updated: cases?.length || 0 };
  } catch (e) { results.priorities = { error: e.message }; }

  // 4. Cleanup expired data
  try { await db.rpc('cleanup_expired_data'); results.cleanup = { done: true }; } catch (e) { results.cleanup = { error: e.message }; }

  // 5. Stale P1 alert
  try {
    const cutoff = new Date(Date.now() - 24*60*60*1000).toISOString();
    const { data: stale } = await db.from('cases').select('id, case_number').eq('priority','p1').eq('is_archived',false).lt('last_activity_at', cutoff);
    if (stale?.length) await log({ action: 're_contact_logged', notes: `ALERT: ${stale.length} stale P1 cases: ${stale.map(c=>c.case_number).join(', ')}` });
    results.staleP1 = { count: stale?.length || 0 };
  } catch (e) { results.staleP1 = { error: e.message }; }

  // 6. Google Sheets sync
  try {
    const { data: sheetCfg } = await db.from('system_config').select('config_value').eq('config_key','google_sheet_id').single();
    if (sheetCfg?.config_value) {
      const { syncAllToSheets } = await import('../../../lib/sheets');
      results.sheets = await syncAllToSheets();
    } else { results.sheets = { skipped: 'not_configured' }; }
  } catch (e) { results.sheets = { error: e.message }; }

  return res.status(200).json({ success: true, ran_at: new Date().toISOString(), results });
}
