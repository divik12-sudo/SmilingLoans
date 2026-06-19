import { createClient } from '@supabase/supabase-js';

// ─── Server-side client (Service Role) ─────────────────────
// PHASE 4 AUTHZ-1: This client bypasses RLS intentionally.
// ALL authorization checks MUST be done in application code
// BEFORE calling any function that uses this client.
// Never expose this client or its key to the browser.
const supabaseAdmin = () =>
  createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

// ─── Browser / anon client (RLS enforced) ──────────────────
const supabaseAnon = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

export { supabaseAdmin, supabaseAnon };
export default supabaseAdmin;
