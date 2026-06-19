import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import supabaseAdmin from './supabase';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRY = '12h';
const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '5');
const MAX_OTP_ATTEMPTS = parseInt(process.env.MAX_OTP_ATTEMPTS || '3');
const LOCKOUT_MINUTES = parseInt(process.env.OTP_LOCKOUT_MINUTES || '10');

// ─── Generate a 6-digit OTP ─────────────────────────────────
function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ─── Save OTP (hashed) to DB ────────────────────────────────
// Phase 4 AUTH-3: 5 min expiry, invalidate prior OTPs
export async function createOTP(phone) {
  const db = supabaseAdmin();
  const otp = generateOTP();
  const hash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // Invalidate all prior unused OTPs for this number (Phase 4 AUTH-3)
  await db
    .from('otp_store')
    .update({ is_used: true })
    .eq('phone', phone)
    .eq('is_used', false);

  await db.from('otp_store').insert({
    phone,
    otp_hash: hash,
    expires_at: expiresAt,
  });

  return otp; // Return plaintext OTP to send via MSG91
}

// ─── Verify OTP ─────────────────────────────────────────────
export async function verifyOTP(phone, otp) {
  const db = supabaseAdmin();

  // Phase 4 AUTH-6: Explicitly check for hardcoded bypass (dev protection)
  if (process.env.NODE_ENV === 'production') {
    const dangerousPatterns = ['000000', '123456', '111111', 'bypass'];
    if (dangerousPatterns.includes(String(otp).toLowerCase())) {
      return { success: false, reason: 'invalid_otp' };
    }
  }

  const { data: otpRecord, error } = await db
    .from('otp_store')
    .select('*')
    .eq('phone', phone)
    .eq('is_used', false)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !otpRecord) {
    return { success: false, reason: 'no_valid_otp' };
  }

  // Check attempt count
  if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
    await db.from('otp_store').update({ is_used: true }).eq('id', otpRecord.id);
    return { success: false, reason: 'max_attempts' };
  }

  // Verify hash
  const valid = await bcrypt.compare(String(otp), otpRecord.otp_hash);

  if (!valid) {
    await db
      .from('otp_store')
      .update({ attempts: otpRecord.attempts + 1 })
      .eq('id', otpRecord.id);
    return {
      success: false,
      reason: 'invalid_otp',
      attemptsLeft: MAX_OTP_ATTEMPTS - (otpRecord.attempts + 1),
    };
  }

  // Mark used immediately (Phase 4 AUTH-3: invalidate on first use)
  await db.from('otp_store').update({ is_used: true }).eq('id', otpRecord.id);
  return { success: true };
}

// ─── Resolve role from phone number ─────────────────────────
// Phase 4 AUTHZ-2: explicit precedence Admin > CoAdmin > Employee > DocBoy > Customer
// Numbers appearing in multiple lists are flagged (not silently resolved)
export async function resolveRoleFromPhone(phone) {
  const db = supabaseAdmin();

  // Look up in all role tables simultaneously
  const [adminRes, coAdminRes, empRes, docBoyRes, customerRes] = await Promise.all([
    db.from('admins').select('id, name').eq('phone', phone).eq('is_active', true).single(),
    db.from('co_admins').select('id, name').eq('phone', phone).eq('is_active', true).single(),
    db.from('employees').select('id, name').eq('phone', phone).eq('is_active', true).single(),
    db.from('doc_boys').select('id, name').eq('phone', phone).eq('is_active', true).single(),
    db.from('customers').select('id, name').eq('phone', phone).single(),
  ]);

  const matches = [];
  if (adminRes.data) matches.push({ role: 'admin', ...adminRes.data });
  if (coAdminRes.data) matches.push({ role: 'coadmin', ...coAdminRes.data });
  if (empRes.data) matches.push({ role: 'employee', ...empRes.data });
  if (docBoyRes.data) matches.push({ role: 'docboy', ...docBoyRes.data });
  if (customerRes.data) matches.push({ role: 'customer', ...customerRes.data });

  if (matches.length === 0) {
    return { found: false };
  }

  // Phase 4 AUTHZ-2: Flag if number appears in multiple privileged lists
  const privilegedMatches = matches.filter((m) => m.role !== 'customer');
  if (privilegedMatches.length > 1) {
    // Log this anomaly - number in multiple privilege lists
    await db.from('audit_log').insert({
      action: 'case_created', // Using nearest available enum; ideally add 'security_anomaly'
      notes: `Phone ${phone} found in multiple role lists: ${privilegedMatches.map((m) => m.role).join(', ')}`,
    });
  }

  // Enforce precedence: Admin > CoAdmin > Employee > DocBoy > Customer
  const precedence = ['admin', 'coadmin', 'employee', 'docboy', 'customer'];
  matches.sort((a, b) => precedence.indexOf(a.role) - precedence.indexOf(b.role));
  const resolved = matches[0];

  return { found: true, role: resolved.role, userId: resolved.id, name: resolved.name };
}

// ─── Issue JWT ──────────────────────────────────────────────
export function issueJWT(userId, role, name, phone) {
  const jti = uuidv4(); // Unique JWT ID for blacklisting (Phase 4 AUTH-9)
  const token = jwt.sign(
    { sub: userId, role, name, phone, jti },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );
  return { token, jti };
}

// ─── Verify JWT ─────────────────────────────────────────────
export async function verifyJWT(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // Phase 4 AUTH-9: Check if JWT is blacklisted (force-logout)
    const db = supabaseAdmin();
    const { data: blacklisted } = await db
      .from('jwt_blacklist')
      .select('jti')
      .eq('jti', decoded.jti)
      .single();

    if (blacklisted) {
      return { valid: false, reason: 'blacklisted' };
    }

    return { valid: true, decoded };
  } catch (err) {
    return { valid: false, reason: err.message };
  }
}

// ─── Create session record ───────────────────────────────────
export async function createSession({ userId, role, name, phone, jti, ip, userAgent }) {
  const db = supabaseAdmin();

  // Phase 4 AUTH-7: Detect new device / suspicious login for admin roles
  if (['admin', 'coadmin'].includes(role)) {
    const { data: priorSessions } = await db
      .from('active_sessions')
      .select('ip_address, user_agent')
      .eq('user_id', userId)
      .eq('user_role', role)
      .order('logged_in_at', { ascending: false })
      .limit(5);

    const knownIPs = (priorSessions || []).map((s) => s.ip_address);
    const isNewDevice = !knownIPs.includes(ip);

    if (isNewDevice && (priorSessions || []).length > 0) {
      // Log security event for new device privileged login
      await db.from('audit_log').insert({
        action: 'settings_changed', // closest available; ideally 'security_alert'
        performed_by_role: role,
        performed_by_id: userId,
        performed_by_name: name,
        ip_address: ip,
        notes: `NEW DEVICE LOGIN ALERT: ${role} logged in from new IP ${ip}`,
      });
    }
  }

  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  await db.from('active_sessions').insert({
    user_id: userId,
    user_role: role,
    user_name: name,
    user_phone: phone,
    jwt_jti: jti,
    ip_address: ip,
    user_agent: userAgent,
    expires_at: expiresAt,
  });
}

// ─── Force logout (blacklist JWT) ───────────────────────────
export async function forceLogout(jti, expiresAt) {
  const db = supabaseAdmin();
  await db.from('jwt_blacklist').insert({ jti, expires_at: expiresAt });
  await db.from('active_sessions').update({ is_force_logout: true }).eq('jwt_jti', jti);
}

// ─── Force logout ALL sessions for a user ───────────────────
export async function forceLogoutAll(userId, role) {
  const db = supabaseAdmin();
  const { data: sessions } = await db
    .from('active_sessions')
    .select('jwt_jti, expires_at')
    .eq('user_id', userId)
    .eq('user_role', role)
    .eq('is_force_logout', false);

  if (sessions?.length) {
    await db.from('jwt_blacklist').insert(
      sessions.map((s) => ({ jti: s.jwt_jti, expires_at: s.expires_at }))
    );
    await db
      .from('active_sessions')
      .update({ is_force_logout: true })
      .in('jwt_jti', sessions.map((s) => s.jwt_jti));
  }
}

// ─── Update session last_active_at ──────────────────────────
export async function touchSession(jti) {
  const db = supabaseAdmin();
  await db
    .from('active_sessions')
    .update({ last_active_at: new Date().toISOString() })
    .eq('jwt_jti', jti);
}

// ─── Extract JWT from request ───────────────────────────────
export function extractToken(req) {
  const authHeader = req.headers?.authorization;
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7);
  const cookieHeader = req.headers?.cookie || '';
  const match = cookieHeader.match(/sl_token=([^;]+)/);
  return match ? match[1] : null;
}

// ─── Require auth middleware (use in API routes) ─────────────
export async function requireAuth(req, res, allowedRoles = []) {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Not authenticated' });
    return null;
  }

  const { valid, decoded, reason } = await verifyJWT(token);
  if (!valid) {
    res.status(401).json({ error: 'Session expired or invalid', reason });
    return null;
  }

  if (allowedRoles.length && !allowedRoles.includes(decoded.role)) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return null;
  }

  await touchSession(decoded.jti);
  return decoded;
}
