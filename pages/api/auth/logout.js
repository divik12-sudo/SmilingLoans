import { serialize } from 'cookie';
import { verifyJWT, forceLogout, extractToken } from '../../../lib/auth';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const token = extractToken(req);
  if (token) {
    const { valid, decoded } = await verifyJWT(token);
    if (valid && decoded?.jti) {
      await forceLogout(
        decoded.jti,
        new Date(decoded.exp * 1000).toISOString()
      );
    }
  }

  res.setHeader(
    'Set-Cookie',
    serialize('sl_token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 0,
    })
  );

  return res.status(200).json({ success: true });
}
