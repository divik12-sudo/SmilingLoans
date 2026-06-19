import { createOTP } from '../../../lib/auth';
import { sendOTP } from '../../../lib/notifications';
import { checkOtpRateLimit, recordOtpRequest } from '../../../lib/rateLimiter';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { phone } = req.body;

  // ── Validate phone ──────────────────────────────────────────
  if (!phone || !/^[6-9]\d{9}$/.test(phone.replace(/^(\+91|91)/, ''))) {
    return res.status(400).json({ error: 'Invalid Indian mobile number' });
  }
  const cleanPhone = phone.replace(/^(\+91|91)/, '');

  // ── Get client IP ──────────────────────────────────────────
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    'unknown';

  // ── Phase 4 AUTH-4: Rate limit check ──────────────────────
  const rateCheck = await checkOtpRateLimit(cleanPhone, ip);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error:
        rateCheck.reason === 'cooldown'
          ? `Please wait ${rateCheck.waitSeconds}s before requesting another OTP`
          : 'Too many OTP requests. Try again in an hour.',
      waitSeconds: rateCheck.waitSeconds,
    });
  }

  // ── Generate OTP and save hash ─────────────────────────────
  const otp = await createOTP(cleanPhone);

  // ── Send via MSG91 ─────────────────────────────────────────
  const result = await sendOTP(cleanPhone, otp);

  if (!result.sent) {
    return res.status(500).json({
      error: result.dev
        ? 'OTP not configured (check console in dev mode)'
        : 'Failed to send OTP. Please try again.',
    });
  }

  // ── Record the request ─────────────────────────────────────
  await recordOtpRequest(cleanPhone, ip);

  return res.status(200).json({
    success: true,
    message: 'OTP sent successfully',
    ...(result.dev ? { devOtp: otp } : {}),
  });
}
