import supabaseAdmin from './supabase';

const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_PER_NUMBER_PER_HOUR = 5;
const OTP_MAX_PER_IP_PER_HOUR = 10;
const FORM_MAX_PER_IP_PER_HOUR = 20;
const FORM_MAX_PER_PHONE_PER_HOUR = 3;

// ─── Check OTP rate limit for a phone number ───────────────
// Returns { allowed: bool, waitSeconds: number, reason: string }
export async function checkOtpRateLimit(phone, ip) {
  const db = supabaseAdmin();
  const windowStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  // Per-number: count requests in past hour
  const { data: phoneRow } = await db
    .from('otp_rate_limits')
    .select('request_count, last_request_at')
    .eq('phone', phone)
    .gte('window_start', windowStart)
    .order('window_start', { ascending: false })
    .limit(1)
    .single();

  if (phoneRow) {
    // Cooldown check (60 seconds between requests)
    const lastReq = new Date(phoneRow.last_request_at);
    const secondsAgo = (Date.now() - lastReq.getTime()) / 1000;
    if (secondsAgo < OTP_COOLDOWN_SECONDS) {
      return {
        allowed: false,
        waitSeconds: Math.ceil(OTP_COOLDOWN_SECONDS - secondsAgo),
        reason: 'cooldown',
      };
    }
    // Hourly cap check
    if (phoneRow.request_count >= OTP_MAX_PER_NUMBER_PER_HOUR) {
      return {
        allowed: false,
        waitSeconds: 3600,
        reason: 'hourly_limit_phone',
      };
    }
  }

  // Per-IP: count requests in past hour
  if (ip) {
    const { data: ipRows } = await db
      .from('otp_rate_limits')
      .select('request_count')
      .eq('ip_address', ip)
      .gte('window_start', windowStart);

    const ipCount = (ipRows || []).reduce((s, r) => s + r.request_count, 0);
    if (ipCount >= OTP_MAX_PER_IP_PER_HOUR) {
      return {
        allowed: false,
        waitSeconds: 3600,
        reason: 'hourly_limit_ip',
      };
    }
  }

  return { allowed: true };
}

// ─── Record an OTP request ──────────────────────────────────
export async function recordOtpRequest(phone, ip) {
  const db = supabaseAdmin();
  const windowStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  // Upsert phone record
  const { data: existing } = await db
    .from('otp_rate_limits')
    .select('id, request_count')
    .eq('phone', phone)
    .gte('window_start', windowStart)
    .order('window_start', { ascending: false })
    .limit(1)
    .single();

  if (existing) {
    await db
      .from('otp_rate_limits')
      .update({
        request_count: existing.request_count + 1,
        last_request_at: new Date().toISOString(),
      })
      .eq('id', existing.id);
  } else {
    await db.from('otp_rate_limits').insert({
      phone,
      ip_address: ip,
      request_count: 1,
      window_start: new Date().toISOString(),
      last_request_at: new Date().toISOString(),
    });
  }
}

// ─── Check form submission rate limit ──────────────────────
export async function checkFormRateLimit(phone, ip) {
  const db = supabaseAdmin();
  const windowStart = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  if (ip) {
    const { data: ipRows } = await db
      .from('otp_rate_limits')
      .select('request_count')
      .eq('ip_address', ip)
      .gte('window_start', windowStart);

    const ipCount = (ipRows || []).reduce((s, r) => s + r.request_count, 0);
    if (ipCount >= FORM_MAX_PER_IP_PER_HOUR) {
      return { allowed: false, reason: 'ip_limit' };
    }
  }

  if (phone) {
    const { data: phoneRows } = await db
      .from('otp_rate_limits')
      .select('request_count')
      .eq('phone', phone)
      .gte('window_start', windowStart);

    const phoneCount = (phoneRows || []).reduce((s, r) => s + r.request_count, 0);
    if (phoneCount >= FORM_MAX_PER_PHONE_PER_HOUR) {
      return { allowed: false, reason: 'phone_limit' };
    }
  }

  return { allowed: true };
}

// ─── Clean expired records ──────────────────────────────────
export async function cleanupRateLimits() {
  const db = supabaseAdmin();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await db.from('otp_rate_limits').delete().lt('window_start', cutoff);
}
