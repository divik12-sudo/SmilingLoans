# SmilingLoans — Full Stack Application
## Phase 2, 3 & 4 Complete Build

---

## Tech Stack
| Layer       | Technology                         |
|-------------|-------------------------------------|
| Frontend    | Next.js 14 (Pages Router) + Tailwind CSS |
| Backend     | Next.js API Routes (Node.js)        |
| Database    | Supabase (PostgreSQL + RLS)         |
| Auth        | JWT (HttpOnly Cookie) + OTP via MSG91 |
| Messaging   | MSG91 SMS + WhatsApp Business API   |
| Hosting     | Vercel                              |
| Sync        | Google Sheets API                   |

---

## Quick Start

### 1. Clone and install
```bash
git clone <your-repo>
cd smilingloans
npm install
```

### 2. Set up Supabase
1. Create a project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run `supabase/schema.sql` (entire file)
3. Copy your Project URL and API keys

### 3. Configure environment
```bash
cp .env.example .env.local
# Fill in all values in .env.local
```

### 4. Run locally
```bash
npm run dev
# Open http://localhost:3000
```

---

## File Structure

```
smilingloans/
├── supabase/
│   └── schema.sql              ← Run this in Supabase SQL Editor
├── lib/
│   ├── supabase.js             ← DB clients (server + browser)
│   ├── auth.js                 ← OTP, JWT, session management
│   ├── notifications.js        ← MSG91 SMS + WhatsApp
│   ├── rateLimiter.js          ← Rate limiting (Phase 4)
│   ├── audit.js                ← Append-only audit log
│   ├── cases.js                ← Case logic, assignment, archival
│   └── hooks.js                ← React hooks for API + session
├── middleware.js               ← JWT auth guard (all routes)
├── pages/
│   ├── login.js                ← OTP login page
│   ├── api/
│   │   ├── auth/               ← send-otp, verify-otp, logout, me
│   │   ├── cases/              ← submit, index, [id], my-cases
│   │   ├── bank-offers/        ← CRUD for bank offers
│   │   ├── employees/          ← Employee management
│   │   ├── docboys/            ← Doc Boy management
│   │   ├── collection-tasks/   ← Pickup scheduling
│   │   ├── admin/              ← Admin control (sessions, config, audit)
│   │   ├── cms/                ← Website content management
│   │   └── webhooks/
│   │       └── whatsapp.js     ← WhatsApp inbound messages
│   └── dashboard/
│       ├── customer/           ← Case tracker, offers, docs
│       ├── employee/           ← Calling list, case detail panel
│       ├── docboy/             ← Pickup list, mark collected
│       ├── coadmin/            ← Hot leads, bank offers, analytics
│       └── admin/              ← Full control: all 9 tabs
├── components/
│   ├── layout/DashboardLayout.jsx   ← Sidebar + topbar
│   └── shared/UI.jsx               ← All reusable UI components
└── styles/globals.css              ← Tailwind + custom classes
```

---

## Roles & Access

| Role       | Login Via         | Access                                         |
|------------|-------------------|------------------------------------------------|
| `customer` | Any phone (auto)  | Their own case tracker, docs, bank offers      |
| `employee` | Added by Admin    | Their assigned cases, calling list, details    |
| `docboy`   | Added by Admin    | Their pickup schedule, mark collected          |
| `coadmin`  | Added by Admin    | Hot leads, bank offers, doc scheduling         |
| `admin`    | Pre-seeded (9650062354) | Full control of everything            |

---

## Phase 4 Security Summary

| Control | Implementation |
|---------|---------------|
| HttpOnly JWT Cookie | `verify-otp.js` → `Set-Cookie` |
| JWT Blacklist (force logout) | `jwt_blacklist` table + `forceLogout()` |
| OTP 5-min expiry | `otp_store.expires_at` |
| OTP rate limiting | `otp_rate_limits` table, 1/min + 5/hr per number |
| Role-based access | `middleware.js` + `requireAuth()` in every API |
| Audit log (append-only) | `audit_log` table with DB-level delete revoke |
| CSP headers | `next.config.js` headers() |
| CSV injection prevention | `sanitizeCsvCell()` in `lib/cases.js` |
| New device alert | `createSession()` in `lib/auth.js` |
| Encrypted config | `system_config.is_encrypted` flag |

---

## Deployment to Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Login and deploy
vercel login
vercel --prod

# Set environment variables
vercel env add JWT_SECRET
vercel env add SUPABASE_URL
# ... (all vars from .env.example)
```

---

## WhatsApp Webhook Setup

1. Go to Meta Developers → WhatsApp → Configuration → Webhooks
2. Set Callback URL: `https://yourdomain.com/api/webhooks/whatsapp`
3. Set Verify Token: same as `WHATSAPP_VERIFY_TOKEN` in your env
4. Subscribe to: `messages`

---

## Google Sheets Sync (Phase 3)

1. Create a Google Service Account in GCP
2. Share your target Google Sheet with the service account email
3. Base64-encode the service account JSON and set `GOOGLE_SERVICE_ACCOUNT_B64`
4. Set `GOOGLE_SHEET_ID` from your sheet URL

---

## Admin Login

The main admin phone **9650062354** is pre-seeded in the database.
1. Go to `/login`
2. Enter `9650062354`
3. Enter the OTP sent via SMS
4. You'll be redirected to `/dashboard/admin`

---

## Adding Staff

In the Admin Dashboard → Employees / Doc Boys / Co-Admins tab:
1. Click "Add Employee" (or Doc Boy / Co-Admin)
2. Enter name + 10-digit phone
3. They can immediately log in at `/login`

---

## Plugging in the Website Frontend

When you provide the frontend HTML:
1. Place it at `pages/index.js` (converted to JSX)
2. Connect the contact form to `POST /api/cases/submit`
3. Connect the "Schedule Call" button to `POST /api/cases/submit` with `source: 'schedule_call'`
4. Connect the "WhatsApp" button to `https://wa.me/919650062354`
5. The CMS data is available at `GET /api/cms` — fetch it for dynamic content

---

## Support

📞 **+91 96500 62354** | smilingloans.in
