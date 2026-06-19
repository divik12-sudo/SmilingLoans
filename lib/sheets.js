import supabaseAdmin from './supabase';

// ─── Get Google Sheets credentials from DB ───────────────────
async function getSheetConfig() {
  const db = supabaseAdmin();
  const { data } = await db
    .from('system_config')
    .select('config_key, config_value')
    .in('config_key', [
      'google_sheet_id',
      'google_service_account_json',
      'google_sheet_tab_cases',
      'google_sheet_tab_customers',
      'google_sheet_tab_bank_offers',
    ]);

  const cfg = {};
  (data || []).forEach((r) => { cfg[r.config_key] = r.config_value; });
  return cfg;
}

// ─── Get OAuth2 access token from service account ────────────
async function getAccessToken(serviceAccountJson) {
  try {
    const sa = JSON.parse(serviceAccountJson);
    const now = Math.floor(Date.now() / 1000);

    // Build JWT for Google OAuth2
    const header  = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      iss:   sa.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud:   'https://oauth2.googleapis.com/token',
      exp:   now + 3600,
      iat:   now,
    })).toString('base64url');

    // Sign with private key using Web Crypto (edge-compatible)
    const keyData = sa.private_key
      .replace(/-----BEGIN PRIVATE KEY-----/, '')
      .replace(/-----END PRIVATE KEY-----/, '')
      .replace(/\n/g, '');

    const binaryKey = Buffer.from(keyData, 'base64');
    const cryptoKey = await crypto.subtle.importKey(
      'pkcs8', binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false, ['sign']
    );

    const sigBuffer = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      Buffer.from(`${header}.${payload}`)
    );

    const sig = Buffer.from(sigBuffer).toString('base64url');
    const jwt = `${header}.${payload}.${sig}`;

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
    });

    const data = await res.json();
    return data.access_token;
  } catch (err) {
    console.error('[SHEETS] Token error:', err.message);
    return null;
  }
}

// ─── Write rows to a sheet tab ──────────────────────────────
async function writeToSheet(accessToken, sheetId, tabName, rows) {
  // Clear existing data first
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(tabName)}!A1:Z10000:clear`,
    { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } }
  );

  // Write new data
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(tabName)}!A1?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    }
  );

  return res.ok;
}

// ─── Sanitize cell for CSV/Sheets injection ──────────────────
function safe(val) {
  if (val === null || val === undefined) return '';
  const s = String(val);
  return /^[=+\-@\t\r\n]/.test(s) ? `'${s}` : s;
}

// ─── Sync Cases to Google Sheets ────────────────────────────
export async function syncCasesToSheets() {
  const cfg = await getSheetConfig();
  if (!cfg.google_sheet_id || !cfg.google_service_account_json) {
    return { synced: false, reason: 'not_configured' };
  }

  const db = supabaseAdmin();
  const { data: cases } = await db
    .from('cases')
    .select(`
      id, case_number, stage, priority, loan_type, loan_amount_required,
      is_lost, is_archived, last_activity_at, created_at,
      customers(name, phone, email, city),
      employees:assigned_employee_id(name),
      doc_boys:assigned_docboy_id(name),
      case_details(employment_type, monthly_income, cibil_score, property_type, property_value)
    `)
    .order('created_at', { ascending: false })
    .limit(5000);

  const token = await getAccessToken(cfg.google_service_account_json);
  if (!token) return { synced: false, reason: 'auth_failed' };

  const headers = [
    'Case #', 'Customer Name', 'Phone', 'Email', 'City',
    'Loan Type', 'Amount (₹)', 'Stage', 'Priority',
    'Employment', 'Monthly Income', 'CIBIL', 'Property Type', 'Property Value',
    'Assigned Advisor', 'Doc Boy', 'Lost?', 'Archived?',
    'Last Activity', 'Created On',
  ];

  const rows = [
    headers,
    ...(cases || []).map((c) => [
      safe(c.case_number),
      safe(c.customers?.name),
      safe(c.customers?.phone),
      safe(c.customers?.email),
      safe(c.customers?.city),
      safe(c.loan_type?.replace(/_/g, ' ')),
      safe(c.loan_amount_required),
      safe(c.stage?.replace(/_/g, ' ')),
      safe(c.priority?.toUpperCase()),
      safe(c.case_details?.employment_type?.replace(/_/g, ' ')),
      safe(c.case_details?.monthly_income),
      safe(c.case_details?.cibil_score),
      safe(c.case_details?.property_type?.replace(/_/g, ' ')),
      safe(c.case_details?.property_value),
      safe(c.employees?.name),
      safe(c.doc_boys?.name),
      safe(c.is_lost ? 'Yes' : 'No'),
      safe(c.is_archived ? 'Yes' : 'No'),
      safe(new Date(c.last_activity_at).toLocaleString('en-IN')),
      safe(new Date(c.created_at).toLocaleDateString('en-IN')),
    ]),
  ];

  const tabName = cfg.google_sheet_tab_cases || 'Cases';
  const ok = await writeToSheet(token, cfg.google_sheet_id, tabName, rows);

  return { synced: ok, rows: rows.length - 1 };
}

// ─── Sync Customers to Google Sheets ────────────────────────
export async function syncCustomersToSheets() {
  const cfg = await getSheetConfig();
  if (!cfg.google_sheet_id || !cfg.google_service_account_json) {
    return { synced: false, reason: 'not_configured' };
  }

  const db = supabaseAdmin();
  const { data: customers } = await db
    .from('customers')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(5000);

  const token = await getAccessToken(cfg.google_service_account_json);
  if (!token) return { synced: false, reason: 'auth_failed' };

  const headers = ['ID', 'Name', 'Phone', 'Email', 'City', 'Consent', 'Created'];
  const rows = [
    headers,
    ...(customers || []).map((c) => [
      safe(c.id),
      safe(c.name),
      safe(c.phone),
      safe(c.email),
      safe(c.city),
      safe(c.consent_given ? 'Yes' : 'No'),
      safe(new Date(c.created_at).toLocaleDateString('en-IN')),
    ]),
  ];

  const tabName = cfg.google_sheet_tab_customers || 'Customers';
  const ok = await writeToSheet(token, cfg.google_sheet_id, tabName, rows);
  return { synced: ok, rows: rows.length - 1 };
}

// ─── Sync Bank Offers to Google Sheets ───────────────────────
export async function syncBankOffersToSheets() {
  const cfg = await getSheetConfig();
  if (!cfg.google_sheet_id || !cfg.google_service_account_json) {
    return { synced: false, reason: 'not_configured' };
  }

  const db = supabaseAdmin();
  const { data: offers } = await db
    .from('bank_offers')
    .select('*, cases(case_number, customers(name, phone))')
    .order('created_at', { ascending: false })
    .limit(5000);

  const token = await getAccessToken(cfg.google_service_account_json);
  if (!token) return { synced: false, reason: 'auth_failed' };

  const headers = ['Case #', 'Customer', 'Phone', 'Bank', 'Rate (%)', 'Max Loan (₹)', 'Tenure (mo)', 'Proc Fee (₹)', 'Status', 'Added On'];
  const rows = [
    headers,
    ...(offers || []).map((o) => [
      safe(o.cases?.case_number),
      safe(o.cases?.customers?.name),
      safe(o.cases?.customers?.phone),
      safe(o.bank_name),
      safe(o.interest_rate),
      safe(o.max_loan_amount),
      safe(o.tenure_months),
      safe(o.processing_fee),
      safe(o.status),
      safe(new Date(o.created_at).toLocaleDateString('en-IN')),
    ]),
  ];

  const tabName = cfg.google_sheet_tab_bank_offers || 'BankOffers';
  const ok = await writeToSheet(token, cfg.google_sheet_id, tabName, rows);
  return { synced: ok, rows: rows.length - 1 };
}

// ─── Full sync (all tabs) ────────────────────────────────────
export async function syncAllToSheets() {
  const [cases, customers, offers] = await Promise.allSettled([
    syncCasesToSheets(),
    syncCustomersToSheets(),
    syncBankOffersToSheets(),
  ]);

  return {
    cases:     cases.status     === 'fulfilled' ? cases.value     : { synced: false, error: cases.reason?.message },
    customers: customers.status === 'fulfilled' ? customers.value : { synced: false, error: customers.reason?.message },
    offers:    offers.status    === 'fulfilled' ? offers.value    : { synced: false, error: offers.reason?.message },
  };
}
