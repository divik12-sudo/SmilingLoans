import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET);

// ─── Route permission map ────────────────────────────────────
const ROLE_ROUTES = {
  '/dashboard/customer': ['customer'],
  '/dashboard/employee': ['employee'],
  '/dashboard/docboy':   ['docboy'],
  '/dashboard/coadmin':  ['coadmin', 'admin'],
  '/dashboard/admin':    ['admin'],
};

const API_ROLES = {
  '/api/cases':               ['employee', 'coadmin', 'admin'],
  '/api/bank-offers':         ['coadmin', 'admin'],
  '/api/employees':           ['admin'],
  '/api/docboys':             ['admin', 'coadmin'],
  '/api/collection-tasks':    ['docboy', 'employee', 'coadmin', 'admin'],
  '/api/admin':               ['admin'],
  '/api/cms':                 ['admin'],
  '/api/sheets':              ['admin'],
  '/api/notifications':       ['employee', 'coadmin', 'admin'],
};

export async function middleware(req) {
  const { pathname } = req.nextUrl;

  // ── Public routes — allow through ──────────────────────────
  const PUBLIC = ['/', '/login', '/api/auth/send-otp', '/api/auth/verify-otp',
                  '/api/webhooks/whatsapp', '/api/cases/submit'];
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith('/api/webhooks'))) {
    return NextResponse.next();
  }

  // ── Static assets — allow through ─────────────────────────
  if (pathname.startsWith('/_next') || pathname.startsWith('/favicon') ||
      pathname.startsWith('/public') || pathname.startsWith('/uploads')) {
    return NextResponse.next();
  }

  // ── Extract token ──────────────────────────────────────────
  const token =
    req.cookies.get('sl_token')?.value ||
    req.headers.get('authorization')?.replace('Bearer ', '');

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  // ── Verify JWT (edge-safe with jose) ──────────────────────
  let decoded;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    decoded = payload;
  } catch {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Token invalid or expired' }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  const { role } = decoded;

  // ── Dashboard route guard ──────────────────────────────────
  for (const [route, allowedRoles] of Object.entries(ROLE_ROUTES)) {
    if (pathname.startsWith(route)) {
      if (!allowedRoles.includes(role)) {
        const redirect = getDashboardForRole(role);
        const url = req.nextUrl.clone();
        url.pathname = redirect;
        return NextResponse.redirect(url);
      }
    }
  }

  // ── API route guard ────────────────────────────────────────
  for (const [route, allowedRoles] of Object.entries(API_ROLES)) {
    if (pathname.startsWith(route)) {
      if (!allowedRoles.includes(role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }
  }

  // ── Security headers on every response ────────────────────
  const response = NextResponse.next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Cache-Control', 'no-store, private');
  return response;
}

function getDashboardForRole(role) {
  const map = {
    admin:    '/dashboard/admin',
    coadmin:  '/dashboard/coadmin',
    employee: '/dashboard/employee',
    docboy:   '/dashboard/docboy',
    customer: '/dashboard/customer',
  };
  return map[role] || '/login';
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
