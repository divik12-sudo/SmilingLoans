import supabaseAdmin from './supabase';

// Append-only — never update or delete audit records
// Phase 4 AUDIT-1: tamper resistance enforced at DB level too

export async function log({
  caseId = null,
  action,
  performedByRole = null,
  performedById = null,
  performedByName = null,
  beforeState = null,
  afterState = null,
  ipAddress = null,
  userAgent = null,
  notes = null,
}) {
  const db = supabaseAdmin();
  const { error } = await db.from('audit_log').insert({
    case_id: caseId,
    action,
    performed_by_role: performedByRole,
    performed_by_id: performedById,
    performed_by_name: performedByName,
    before_state: beforeState,
    after_state: afterState,
    ip_address: ipAddress,
    user_agent: userAgent,
    notes,
  });

  if (error) {
    // Don't crash on audit failure, but do log it
    console.error('[AUDIT ERROR]', error.message);
  }
}

// ─── Check for suspicious activity patterns ──────────────────
// Phase 4 AUDIT-2: alert on suspicious patterns
export async function checkAlertPatterns(action, performedById, ipAddress) {
  const db = supabaseAdmin();
  const ONE_HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  // Bulk export alert
  if (action === 'bulk_export') {
    const { count } = await db
      .from('audit_log')
      .select('id', { count: 'exact' })
      .eq('action', 'bulk_export')
      .eq('performed_by_id', performedById)
      .gte('created_at', ONE_HOUR_AGO);

    if (count >= 3) {
      await log({
        action: 'bulk_export',
        performedById,
        notes: `ALERT: Excessive bulk exports (${count}) in last hour from same user`,
        ipAddress,
      });
    }
  }

  // Off-hours admin activity (before 7AM or after 11PM)
  const hour = new Date().getHours();
  if ((hour < 7 || hour >= 23) && ['admin', 'coadmin'].includes(action)) {
    await log({
      action: 'settings_changed',
      performedById,
      ipAddress,
      notes: `ALERT: Off-hours privileged activity at hour ${hour}`,
    });
  }
}
