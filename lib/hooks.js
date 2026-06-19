import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';

// ─── useApi: fetch wrapper with auth cookie ──────────────────
export function useApi() {
  const router = useRouter();

  const call = useCallback(async (url, options = {}) => {
    try {
      const res = await fetch(url, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        credentials: 'include',
      });

      if (res.status === 401) { router.push('/login'); return null; }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || 'Request failed');
      }
      return res.json();
    } catch (err) {
      throw err;
    }
  }, [router]);

  return call;
}

// ─── useSession: decode JWT payload from cookie ─────────────
export function useSession() {
  const [session, setSession] = useState(null);
  const router = useRouter();

  useEffect(() => {
    // Read cookie client-side (not httpOnly so we echo it in a separate non-sensitive cookie)
    // Actually we call /api/auth/me to get session info
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!data) router.push('/login');
        else setSession(data);
      })
      .catch(() => router.push('/login'));
  }, []);

  return session;
}

// ─── useLogout: clear cookie and redirect ───────────────────
export function useLogout() {
  const router = useRouter();
  return async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.push('/login');
  };
}
