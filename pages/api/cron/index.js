import supabaseAdmin from '../../../lib/supabase';
import { archiveInactiveCases } from '../../../lib/cases';
import { syncAllToSheets } from '../../../lib/sheets';
import { cleanupRateLimits } from '../../../lib/rateLimiter';
import { notifyCustomer } from '../../../lib/notifications';
import { log } from '../../../lib/audit';

// ─── Vercel Cron: configure in vercel.json ───────────────────
// { "crons": [{ "path": "/api/cron", "schedule": "0 */6 * * *" }] }

export default async function handler(req, res) {
  // Verify Vercel cron or manual secret call
  const authHeader = req.headers.authorization;
  const cronSecret = process.env.CRON_SECRET;

  const isVercelCron = req.headers['x-vercel-cron'] === '1';
  const isManual = cronSecret && authHeader === `Bearer ${cronSecret}`;

  if (!isVercelCron && !isManual) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const results = {};
  const errors  = {};

  // ── 1. Archive inactive cases ────────────────────────────
  try {
    results.archive = await archiveInactiveCases();
  } catch (err) {
    errors.archive = err.message;
    console.error('[CRON] Archive error:', err.message);
  }

  // ── 2. Doc collection reminders ──────────────────────────
  try {
    results.reminders = await sendDocReminders();
  } catch (err) {
    errors.reminders = err.message;
    console.error('[CRON] Reminder error:', err.message);
  }

  // ── 3. Recalculate stale priorities ─────────────────────
  try {
    results.priorities = await recalcAllPriorities();
  } catch (err) {
    errors.priorities = err.message;
    console.error('[CRON] Priority error:', err.message);
  }

  // ── 4. Google Sheets auto-sync (runs at midnight only) ──
  const hour = new Date().getUTCHours();
  if (hour === 0 || hour === 6 || hour === 12 || hour === 18) {
    try {
      results.sheets = await syncAllToSheets();
    } catch (err) {
      errors.sheets = err.message;
      console.error('[CRON] Sheets sync error:', err.message);
    }
  }

  // ── 5. Cleanup expired OTPs and rate limits ──────────────
  try {
    await cleanupRateLimits();
    const db = supabaseAdmin();
    await db.from('otp_store').delete().lt('expires_at', new Date().toISOString());
    await db.from('jwt_blacklist').delete().lt('expires_at', new Date().toISOString());
    await db.from('active_sessions').delete().lt('expires_at', new Date().toISOString());
    results.cleanup = { done: true };
  } catch (err) {
    errors.cleanup = err.message;
  }

  // ── 6. SLA breach alerts ─────────────────────────────────
  try {
    results.sla = await checkSLABreaches();
  } catch (err) {
    errors.sla = err.message;
  }

  await log({
    action: 'settings_changed',
    notes: `Cron run complete. Results: ${JSON.stringify(results)}. Errors: ${JSON.stringify(errors)}`,
  });

  return res.status(200).json({
    ok: true,
    ran_at: new Date().toISOString(),
    results,
    errors: Object.keys(errors).length ? errors : undefined,
  });
}

// ── Send doc-collection reminders (day before pickup) ────────
async function sendDocReminders() {
  const db = supabaseAdmin();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  const { data: tasks } = await db
    .from('collection_tasks')
    .select('*, cases(customers(name, phone)), doc_boys:doc_boy_id(name, phone)')
    .eq('collection_date', tomorrowStr)
    .eq('is_collected', false)
    .eq('reminder_sent', false);

  if (!tasks?.length) return { sent: 0 };

  let sent = 0;
  for (const task of tasks) {
    const customerPhone = task.cases?.customers?.phone;
    if (!customerPhone) continue;

    try {
      await notifyCustomer({
        phone: customerPhone,
        templateKey: 'doc_collection_reminder',
        vars: {
          doc_boy_name: task.doc_boys?.name || 'our executive',
          date: new Date(task.collection_date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
          time_slot: task.time_slot,
          doc_boy_phone: task.doc_boys?.phone || '',
        },
        caseId: task.case_id,
      });

      await db.from('collection_tasks').update({ reminder_sent: true }).eq('id', task.id);
      sent++;
    } catch (err) {
      console.error('[CRON] Reminder failed for task', task.id, err.message);
    }
  }

  return { sent };
}

// ── Recalculate priority for all active cases ─────────────────
async function recalcAllPriorities() {
  const db = supabaseAdmin();

  // P1: has unactioned re-contact request
  await db.rpc('recalc_priorities_batch').catch(() => {
    // If RPC doesn't exist, do it in JS
  });

  // Simple batch via SQL updates
  // P1: re-contact
  await db
    .from('cases')
    .update({ priority: 'p1' })
    .in('id',
      (await db.from('re_contact_requests').select('case_id').eq('is_actioned', false)).data?.map(r => r.case_id) || []
    );

  // P2: offers shared but no response (stage = offers_ready for 2+ days)
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString();
  await db
    .from('cases')
    .update({ priority: 'p2' })
    .eq('stage', 'offers_ready')
    .lt('last_activity_at', twoDaysAgo)
    .neq('priority', 'p1');

  // P3: no activity in 3+ days
  const threeDaysAgo = new Date(Date.now() - 3 * 86400000).toISOString();
  await db
    .from('cases')
    .update({ priority: 'p3' })
    .lt('last_activity_at', threeDaysAgo)
    .neq('priority', 'p1')
    .neq('priority', 'p2')
    .eq('is_archived', false)
    .eq('is_lost', false);

  // P4: everything else
  const recentCutoff = new Date(Date.now() - 3 * 86400000).toISOString();
  await db
    .from('cases')
    .update({ priority: 'p4' })
    .gte('last_activity_at', recentCutoff)
    .neq('priority', 'p1')
    .neq('priority', 'p2')
    .eq('is_archived', false)
    .eq('is_lost', false);

  return { done: true };
}

// ── SLA breach detection ─────────────────────────────────────
async function checkSLABreaches() {
  const db = supabaseAdmin();

  const { data: config } = await db
    .from('system_config')
    .select('config_value')
    .eq('config_key', 'sla_days_per_stage')
    .single();

  let sla = { details_collection: 3, bank_matching: 5, doc_collection_scheduled: 3 };
  try { if (config?.config_value) sla = JSON.parse(config.config_value); } catch {}

  const breaches = [];
  for (const [stage, days] of Object.entries(sla)) {
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    const { data: breachedCases } = await db
      .from('cases')
      .select('id, case_number, assigned_employee_id, employees:assigned_employee_id(phone, name)')
      .eq('stage', stage)
      .lt('last_activity_at', cutoff)
      .eq('is_archived', false)
      .eq('is_lost', false);

    if (breachedCases?.length) {
      breaches.push({ stage, count: breachedCases.length });
    }
  }

  return { breaches };
}
