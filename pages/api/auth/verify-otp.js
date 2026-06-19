import { serialize } from 'cookie';
import { verifyOTP, resolveRoleFromPhone, issueJWT, createSession } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { phone, otp } = req.body;

  if (!phone || !otp) {
    return res.status(400).json({ error: 'Phone and OTP are required' });
  }
  const cleanPhone = phone.replace(/^(\+91|91)/, '');

  // ── Verify OTP ─────────────────────────────────────────────
  const otpResult = await verifyOTP(cleanPhone, String(otp));

  if (!otpResult.success) {
    const messages = {
      no_valid_otp:  'OTP expired or not found. Please request a new one.',
      invalid_otp:   `Incorrect OTP.${otpResult.attemptsLeft !== undefined ? ` ${otpResult.attemptsLeft} attempts remaining.` : ''}`,
      max_attempts:  'Too many incorrect attempts. Please request a new OTP.',
    };
    return res.status(401).json({ error: messages[otpResult.reason] || 'Invalid OTP' });
  }

  // ── Resolve role ───────────────────────────────────────────
  const resolved = await resolveRoleFromPhone(cleanPhone);

  if (!resolved.found) {
    // Auto-register as customer if phone not known to the system
    const db = supabaseAdmin();
    const { data: newCustomer, error } = await db
      .from('customers')
      .insert({ phone: cleanPhone })
      .select('id, name')
      .single();

    if (error) {
      return res.status(500).json({ error: 'Account setup failed. Please contact support.' });
    }

    resolved.found = true;
    resolved.role = 'customer';
    resolved.userId = newCustomer.id;
    resolved.name = newCustomer.name || 'Customer';
  }

  const { role, userId, name } = resolved;

  // ── Issue JWT ──────────────────────────────────────────────
  const { token, jti } = issueJWT(userId, role, name || '', cleanPhone);

  // ── Get client info ────────────────────────────────────────
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    'unknown';
  const userAgent = req.headers['user-agent'] || '';

  // ── Create session record ──────────────────────────────────
  await createSession({ userId, role, name: name || '', phone: cleanPhone, jti, ip, userAgent });

  // ── Set HttpOnly cookie (Phase 4 AUTH-1) ──────────────────
  res.setHeader(
    'Set-Cookie',
    serialize('sl_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 60 * 60 * 12, // 12 hours
    })
  );

  const dashboardMap = {
    admin:    '/dashboard/admin',
    coadmin:  '/dashboard/coadmin',
    employee: '/dashboard/employee',
    docboy:   '/dashboard/docboy',
    customer: '/dashboard/customer',
  };

  return res.status(200).json({
    success: true,
    role,
    name: name || '',
    redirect: dashboardMap[role],
  });
}
