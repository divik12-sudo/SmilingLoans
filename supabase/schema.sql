-- ============================================================
-- SMILINGLOANS — COMPLETE SUPABASE DATABASE SCHEMA
-- Phase 2, 3 & 4 (Security-hardened from day one)
-- Run this entire file in the Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- ENUMS
-- ============================================================

CREATE TYPE user_role AS ENUM ('customer', 'employee', 'docboy', 'coadmin', 'admin');
CREATE TYPE case_stage AS ENUM (
  'inquiry_submitted',
  'advisor_assigned',
  'details_collection',
  'hot_lead',
  'bank_matching',
  'offers_ready',
  'doc_collection_scheduled',
  'docs_collected',
  'processing',
  'sanctioned',
  'disbursed',
  'lost'
);
CREATE TYPE case_source AS ENUM ('contact_form', 'whatsapp', 'schedule_call');
CREATE TYPE loan_type AS ENUM ('home_loan', 'lap', 'balance_transfer', 'construction_loan', 'plot_loan', 'nri_home_loan');
CREATE TYPE employment_type AS ENUM ('salaried', 'self_employed', 'business_owner');
CREATE TYPE property_type AS ENUM ('under_construction', 'ready_to_move', 'plot');
CREATE TYPE time_slot AS ENUM ('morning', 'afternoon', 'evening');
CREATE TYPE doc_status AS ENUM ('pending', 'under_review', 'accepted', 'rejected');
CREATE TYPE offer_status AS ENUM ('proposed', 'shared', 'selected', 'rejected');
CREATE TYPE priority_level AS ENUM ('p1', 'p2', 'p3', 'p4');
CREATE TYPE notification_channel AS ENUM ('whatsapp', 'sms', 'both');
CREATE TYPE audit_action AS ENUM (
  'case_created', 'stage_changed', 'details_updated', 'case_reassigned',
  'notification_sent', 'lost_lead_marked', 'bank_offer_added', 'doc_collected',
  'case_archived', 'case_restored', 'employee_added', 'employee_removed',
  'docboy_added', 'docboy_removed', 'session_force_logout', 'api_key_updated',
  'cms_updated', 'bulk_export', 'settings_changed', 're_contact_logged'
);
CREATE TYPE lost_reason AS ENUM (
  'went_to_another_broker', 'loan_rejected', 'changed_mind',
  'stopped_responding', 'not_eligible', 'will_come_back', 'other'
);

-- ============================================================
-- TABLE: customers
-- ============================================================
CREATE TABLE customers (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone         VARCHAR(15) UNIQUE NOT NULL,
  name          VARCHAR(255),
  email         VARCHAR(255),
  city          VARCHAR(255),
  consent_given BOOLEAN DEFAULT FALSE,
  consent_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_customers_phone ON customers(phone);

-- ============================================================
-- TABLE: employees
-- ============================================================
CREATE TABLE employees (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone       VARCHAR(15) UNIQUE NOT NULL,
  name        VARCHAR(255) NOT NULL,
  designation VARCHAR(255),
  is_active   BOOLEAN DEFAULT TRUE,
  added_by    VARCHAR(255),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_employees_phone ON employees(phone);

-- ============================================================
-- TABLE: doc_boys
-- ============================================================
CREATE TABLE doc_boys (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone       VARCHAR(15) UNIQUE NOT NULL,
  name        VARCHAR(255) NOT NULL,
  is_active   BOOLEAN DEFAULT TRUE,
  added_by    VARCHAR(255),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_doc_boys_phone ON doc_boys(phone);

-- ============================================================
-- TABLE: co_admins
-- ============================================================
CREATE TABLE co_admins (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone       VARCHAR(15) UNIQUE NOT NULL,
  name        VARCHAR(255) NOT NULL,
  is_active   BOOLEAN DEFAULT TRUE,
  added_by    VARCHAR(255),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLE: admins (Pre-seed with admin phone)
-- ============================================================
CREATE TABLE admins (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone       VARCHAR(15) UNIQUE NOT NULL,
  name        VARCHAR(255) NOT NULL,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed the main admin
INSERT INTO admins (phone, name) VALUES ('9650062354', 'Main Admin');

-- ============================================================
-- TABLE: holiday_schedules
-- ============================================================
CREATE TABLE holiday_schedules (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  person_type    VARCHAR(20) NOT NULL, -- 'employee' or 'docboy'
  person_id      UUID NOT NULL,
  unavailable_date DATE NOT NULL,
  reason         VARCHAR(255),
  created_by     UUID,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_holidays_person ON holiday_schedules(person_type, person_id, unavailable_date);

-- ============================================================
-- TABLE: cases
-- ============================================================
CREATE TABLE cases (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_number          VARCHAR(20) UNIQUE NOT NULL,
  customer_id          UUID REFERENCES customers(id) ON DELETE RESTRICT,
  source               case_source NOT NULL,
  stage                case_stage DEFAULT 'inquiry_submitted',
  loan_type            loan_type,
  loan_amount_required BIGINT,
  assigned_employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  assigned_docboy_id   UUID REFERENCES doc_boys(id) ON DELETE SET NULL,
  priority             priority_level DEFAULT 'p4',
  is_lost              BOOLEAN DEFAULT FALSE,
  is_archived          BOOLEAN DEFAULT FALSE,
  last_activity_at     TIMESTAMPTZ DEFAULT NOW(),
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_cases_customer ON cases(customer_id);
CREATE INDEX idx_cases_employee ON cases(assigned_employee_id);
CREATE INDEX idx_cases_stage ON cases(stage);
CREATE INDEX idx_cases_archived ON cases(is_archived);
CREATE INDEX idx_cases_last_activity ON cases(last_activity_at);

-- Auto-generate case number
CREATE OR REPLACE FUNCTION generate_case_number()
RETURNS TRIGGER AS $$
BEGIN
  NEW.case_number := 'SL' || TO_CHAR(NOW(), 'YYYYMMDD') || LPAD(FLOOR(RANDOM() * 9000 + 1000)::TEXT, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_case_number
BEFORE INSERT ON cases
FOR EACH ROW EXECUTE FUNCTION generate_case_number();

-- ============================================================
-- TABLE: case_details (collected by employee during call)
-- ============================================================
CREATE TABLE case_details (
  id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id                 UUID UNIQUE REFERENCES cases(id) ON DELETE CASCADE,
  -- Loan info
  property_type           property_type,
  property_location       TEXT,
  property_value          BIGINT,
  -- Employment
  employment_type         employment_type,
  company_name            VARCHAR(255),
  monthly_income          BIGINT,
  -- Co-applicant
  has_coapplicant         BOOLEAN DEFAULT FALSE,
  coapplicant_name        VARCHAR(255),
  coapplicant_relation    VARCHAR(100),
  coapplicant_income      BIGINT,
  -- Financial
  existing_emis           BIGINT DEFAULT 0,
  cibil_score             INTEGER,
  existing_bank_relation  VARCHAR(255),
  -- Notes
  special_notes           TEXT,
  -- Timestamps
  collected_by_employee_id UUID REFERENCES employees(id),
  collected_at            TIMESTAMPTZ,
  updated_at              TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLE: bank_offers
-- ============================================================
CREATE TABLE bank_offers (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id           UUID REFERENCES cases(id) ON DELETE CASCADE,
  bank_name         VARCHAR(255) NOT NULL,
  interest_rate     DECIMAL(5,2),
  max_loan_amount   BIGINT,
  tenure_months     INTEGER,
  processing_fee    BIGINT,
  special_conditions TEXT,
  status            offer_status DEFAULT 'proposed',
  added_by_coadmin  UUID REFERENCES co_admins(id),
  notified_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_bank_offers_case ON bank_offers(case_id);

-- ============================================================
-- TABLE: document_checklist
-- ============================================================
CREATE TABLE document_checklist (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id         UUID REFERENCES cases(id) ON DELETE CASCADE,
  document_name   VARCHAR(255) NOT NULL,
  status          doc_status DEFAULT 'pending',
  rejection_reason TEXT,
  updated_by      UUID,
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_docs_case ON document_checklist(case_id);

-- ============================================================
-- TABLE: collection_tasks (doc boy assignments)
-- ============================================================
CREATE TABLE collection_tasks (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id           UUID REFERENCES cases(id) ON DELETE CASCADE,
  doc_boy_id        UUID REFERENCES doc_boys(id) ON DELETE SET NULL,
  collection_address TEXT NOT NULL,
  collection_date   DATE NOT NULL,
  time_slot         time_slot NOT NULL,
  is_collected      BOOLEAN DEFAULT FALSE,
  collected_at      TIMESTAMPTZ,
  notes             TEXT,
  reminder_sent     BOOLEAN DEFAULT FALSE,
  created_by        UUID,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_tasks_docboy ON collection_tasks(doc_boy_id);
CREATE INDEX idx_tasks_date ON collection_tasks(collection_date);

-- ============================================================
-- TABLE: case_notes (internal, not visible to customer)
-- ============================================================
CREATE TABLE case_notes (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id      UUID REFERENCES cases(id) ON DELETE CASCADE,
  note         TEXT NOT NULL,
  note_by_role user_role,
  note_by_id   UUID,
  note_by_name VARCHAR(255),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_notes_case ON case_notes(case_id);

-- ============================================================
-- TABLE: lost_leads
-- ============================================================
CREATE TABLE lost_leads (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id      UUID REFERENCES cases(id) ON DELETE CASCADE,
  reason       lost_reason NOT NULL,
  reason_text  TEXT,
  marked_by_id UUID,
  marked_by    VARCHAR(255),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLE: re_contact_requests
-- ============================================================
CREATE TABLE re_contact_requests (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id      UUID REFERENCES cases(id) ON DELETE CASCADE,
  customer_id  UUID REFERENCES customers(id),
  channel      case_source,
  reason       TEXT NOT NULL,
  is_actioned  BOOLEAN DEFAULT FALSE,
  actioned_by  UUID,
  actioned_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_recontact_case ON re_contact_requests(case_id);

-- ============================================================
-- TABLE: archived_cases
-- ============================================================
CREATE TABLE archived_cases (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id      UUID UNIQUE REFERENCES cases(id),
  archived_at  TIMESTAMPTZ DEFAULT NOW(),
  archived_reason VARCHAR(255) DEFAULT '180_day_inactivity',
  restored_at  TIMESTAMPTZ,
  restored_by  UUID
);

-- ============================================================
-- TABLE: notifications
-- ============================================================
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id     UUID REFERENCES cases(id),
  customer_id UUID REFERENCES customers(id),
  channel     notification_channel,
  template_id VARCHAR(100),
  message     TEXT,
  status      VARCHAR(50) DEFAULT 'sent',
  sent_at     TIMESTAMPTZ DEFAULT NOW(),
  metadata    JSONB
);
CREATE INDEX idx_notif_customer ON notifications(customer_id);
CREATE INDEX idx_notif_case ON notifications(case_id);

-- ============================================================
-- TABLE: audit_log (APPEND-ONLY — revoke UPDATE/DELETE below)
-- ============================================================
CREATE TABLE audit_log (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_id       UUID REFERENCES cases(id),
  action        audit_action NOT NULL,
  performed_by_role user_role,
  performed_by_id   UUID,
  performed_by_name VARCHAR(255),
  before_state  JSONB,
  after_state   JSONB,
  ip_address    INET,
  user_agent    TEXT,
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_audit_case ON audit_log(case_id);
CREATE INDEX idx_audit_action ON audit_log(action);
CREATE INDEX idx_audit_created ON audit_log(created_at);

-- ============================================================
-- TABLE: active_sessions (for admin live monitoring)
-- ============================================================
CREATE TABLE active_sessions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL,
  user_role       user_role NOT NULL,
  user_name       VARCHAR(255),
  user_phone      VARCHAR(15),
  jwt_jti         VARCHAR(255) UNIQUE,  -- JWT ID for blacklisting
  ip_address      INET,
  user_agent      TEXT,
  device_hint     VARCHAR(255),
  geo_hint        VARCHAR(255),
  logged_in_at    TIMESTAMPTZ DEFAULT NOW(),
  last_active_at  TIMESTAMPTZ DEFAULT NOW(),
  is_force_logout BOOLEAN DEFAULT FALSE,
  expires_at      TIMESTAMPTZ
);
CREATE INDEX idx_sessions_user ON active_sessions(user_id, user_role);
CREATE INDEX idx_sessions_jti ON active_sessions(jwt_jti);
CREATE INDEX idx_sessions_active ON active_sessions(is_force_logout);

-- ============================================================
-- TABLE: jwt_blacklist (for force-logout)
-- ============================================================
CREATE TABLE jwt_blacklist (
  jti          VARCHAR(255) PRIMARY KEY,
  blacklisted_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at   TIMESTAMPTZ
);

-- ============================================================
-- TABLE: otp_store (with rate limiting built in)
-- ============================================================
CREATE TABLE otp_store (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone           VARCHAR(15) NOT NULL,
  otp_hash        VARCHAR(255) NOT NULL,  -- bcrypt hash
  attempts        INTEGER DEFAULT 0,
  is_used         BOOLEAN DEFAULT FALSE,
  expires_at      TIMESTAMPTZ NOT NULL,   -- 5 min expiry (Phase 4 AUTH-3)
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_otp_phone ON otp_store(phone);

-- ============================================================
-- TABLE: otp_rate_limits (Phase 4 AUTH-4 — SMS pumping protection)
-- ============================================================
CREATE TABLE otp_rate_limits (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone           VARCHAR(15),
  ip_address      INET,
  request_count   INTEGER DEFAULT 1,
  window_start    TIMESTAMPTZ DEFAULT NOW(),
  last_request_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_rate_phone ON otp_rate_limits(phone, window_start);
CREATE INDEX idx_rate_ip ON otp_rate_limits(ip_address, window_start);

-- ============================================================
-- TABLE: system_config (API keys encrypted, all settings)
-- ============================================================
CREATE TABLE system_config (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  config_key      VARCHAR(255) UNIQUE NOT NULL,
  config_value    TEXT,           -- Store encrypted values here
  is_encrypted    BOOLEAN DEFAULT FALSE,
  description     VARCHAR(500),
  last_updated_by VARCHAR(255),
  last_rotated_at TIMESTAMPTZ,    -- Phase 4 SECRETS-4
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed system config keys
INSERT INTO system_config (config_key, description, config_value) VALUES
('msg91_api_key', 'MSG91 API Key for SMS/OTP', NULL),
('msg91_sender_id', 'MSG91 Sender ID', NULL),
('msg91_otp_template_id', 'MSG91 OTP Template ID', NULL),
('msg91_sms_template_id', 'MSG91 SMS Notification Template ID', NULL),
('whatsapp_phone_number_id', 'WhatsApp Business Phone Number ID', NULL),
('whatsapp_access_token', 'WhatsApp Business API Access Token', NULL),
('whatsapp_webhook_verify_token', 'WhatsApp Webhook Verify Token', NULL),
('whatsapp_account_id', 'WhatsApp Business Account ID', NULL),
('supabase_project_url', 'Supabase Project URL', NULL),
('supabase_anon_key', 'Supabase Anon/Public Key', NULL),
('supabase_service_role_key', 'Supabase Service Role Key', NULL),
('google_sheet_id', 'Google Sheet ID for sync', NULL),
('google_service_account_json', 'Google Service Account JSON (encrypted)', NULL),
('google_sheet_tab_cases', 'Sheet tab name for Cases', 'Cases'),
('google_sheet_tab_customers', 'Sheet tab name for Customers', 'Customers'),
('google_sheet_tab_bank_offers', 'Sheet tab name for Bank Offers', 'BankOffers'),
('vercel_deploy_hook', 'Vercel Deploy Hook URL (NOT full API token)', NULL),
('whatsapp_enabled', 'WhatsApp notifications on/off', 'true'),
('sms_enabled', 'SMS notifications on/off', 'true'),
('auto_assign_cases', 'Auto-assign cases round-robin', 'true'),
('archive_after_days', 'Archive cases after N days of inactivity', '180'),
('sla_days_per_stage', 'SLA thresholds JSON per stage', '{"details_collection":3,"bank_matching":5,"doc_collection_scheduled":3}'),
('working_hours_start', 'Working hours start (24h)', '9'),
('working_hours_end', 'Working hours end (24h)', '20'),
('otp_expiry_minutes', 'OTP expiry in minutes', '5'),
('max_otp_attempts', 'Max OTP attempts before lockout', '3'),
('otp_lockout_minutes', 'OTP lockout duration in minutes', '10'),
('admin_totp_enabled', 'Require TOTP for Admin/CoAdmin', 'false');

-- ============================================================
-- TABLE: notification_templates
-- ============================================================
CREATE TABLE notification_templates (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_key VARCHAR(100) UNIQUE NOT NULL,
  channel      notification_channel,
  subject      VARCHAR(255),
  body         TEXT NOT NULL,
  variables    TEXT[],            -- list of {{variable}} names
  is_active    BOOLEAN DEFAULT TRUE,
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-seed notification templates
INSERT INTO notification_templates (template_key, channel, body, variables) VALUES
('case_created_form', 'both', 'Thank you {{name}}! We have received your enquiry for a {{loan_type}}. Your case number is #{{case_id}}. Our advisor will call you within 24 hours.', ARRAY['name','loan_type','case_id']),
('case_created_whatsapp', 'whatsapp', 'Thank you {{name}}! We have logged your interest in {{loan_type}} of Rs.{{amount}}. Our advisor will call you shortly.', ARRAY['name','loan_type','amount']),
('case_created_schedule', 'sms', 'Hi {{name}}, we have noted your callback request. Our advisor will call you within 24 hours. - SmilingLoans', ARRAY['name']),
('advisor_assigned', 'whatsapp', 'Your SmilingLoans advisor {{employee_name}} has been assigned to your case. They will call you soon.', ARRAY['employee_name']),
('bank_offers_ready', 'both', 'Great news {{name}}! Bank offers are ready for your case. Login to smilingloans.in to view them, or wait for our advisor''s call.', ARRAY['name']),
('doc_collection_scheduled', 'both', '{{doc_boy_name}} from SmilingLoans will visit you on {{date}} during {{time_slot}} to collect your documents. Contact: {{doc_boy_phone}}.', ARRAY['doc_boy_name','date','time_slot','doc_boy_phone']),
('doc_collection_reminder', 'whatsapp', 'Reminder: {{doc_boy_name}} will collect your documents tomorrow {{date}} during {{time_slot}}. Please keep your documents ready.', ARRAY['doc_boy_name','date','time_slot']),
('docs_collected', 'both', 'Your documents have been collected by {{doc_boy_name}}. Your case is now moving to processing. We will keep you updated!', ARRAY['doc_boy_name']),
('loan_sanctioned', 'both', 'Congratulations {{name}}! Your {{loan_type}} of Rs.{{amount}} has been sanctioned by {{bank_name}}. Your advisor will call you with next steps.', ARRAY['name','loan_type','amount','bank_name']),
('loan_disbursed', 'both', 'Congratulations {{name}}! Your loan has been disbursed. Thank you for choosing SmilingLoans!', ARRAY['name']),
('emp_new_case', 'sms', 'New lead assigned: {{customer_name}} ({{phone}}) - {{loan_type}} Rs.{{amount}}. Login to your dashboard. - SmilingLoans', ARRAY['customer_name','phone','loan_type','amount']),
('emp_bank_offers_added', 'sms', 'Bank offers added for {{customer_name}}. Please schedule follow-up callback. Login to dashboard. - SmilingLoans', ARRAY['customer_name']),
('emp_recontact', 'sms', 'Existing customer {{name}} has contacted again. Case #{{case_id}}. Priority elevated. Login to dashboard. - SmilingLoans', ARRAY['name','case_id']);

-- ============================================================
-- TABLE: website_content (CMS — all sections)
-- ============================================================
CREATE TABLE website_content (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  section      VARCHAR(100) NOT NULL,
  field_key    VARCHAR(255) NOT NULL,
  field_value  TEXT,
  field_type   VARCHAR(50) DEFAULT 'text', -- text, html, json, image_url, boolean, number
  sort_order   INTEGER DEFAULT 0,
  is_active    BOOLEAN DEFAULT TRUE,
  updated_by   VARCHAR(255),
  updated_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(section, field_key)
);

-- Pre-seed default CMS content
INSERT INTO website_content (section, field_key, field_value, field_type) VALUES
('navbar', 'company_name', 'SmilingLoans', 'text'),
('navbar', 'phone_number', '+91 9650062354', 'text'),
('navbar', 'login_button_text', 'Login / Track My Case', 'text'),
('navbar', 'cta_button_text', 'Apply Now', 'text'),
('hero', 'badge_text', 'Delhi NCR Trusted Home Loan Partner', 'text'),
('hero', 'title', 'Get the Best Home Loan Rate — Zero Commission', 'text'),
('hero', 'subtitle', 'We compare 70+ lenders so you get the perfect rate. Free. Fast. Trusted.', 'text'),
('hero', 'primary_cta_text', 'Apply for Free', 'text'),
('hero', 'secondary_cta_text', 'Schedule a Call', 'text'),
('hero', 'stat_1_number', '70+', 'text'),
('hero', 'stat_1_label', 'Lenders Compared', 'text'),
('hero', 'stat_2_number', '₹0', 'text'),
('hero', 'stat_2_label', 'Commission from Customer', 'text'),
('hero', 'stat_3_number', '500+', 'text'),
('hero', 'stat_3_label', 'Loans Disbursed', 'text'),
('hero', 'stat_4_number', '5★', 'text'),
('hero', 'stat_4_label', 'Customer Rating', 'text'),
('contact', 'phone', '+91 9650062354', 'text'),
('contact', 'email', 'info@smilingloans.in', 'text'),
('contact', 'address', 'Delhi NCR, India', 'text'),
('contact', 'whatsapp_number', '919650062354', 'text'),
('contact', 'working_hours', 'Mon-Sat: 9AM to 8PM', 'text'),
('footer', 'description', 'Delhi NCR''s trusted home loan broker. Compare 70+ lenders at zero cost.', 'text'),
('footer', 'copyright', '© 2026 SmilingLoans. All rights reserved.', 'text');

-- ============================================================
-- CREATE APPLICATION USER ROLE (LIMITED ACCESS)
-- This role is used by Next.js API routes — NOT the service key
-- ============================================================
-- IMPORTANT: Run this separately with appropriate permissions
-- CREATE ROLE smilingloans_app;
-- GRANT CONNECT ON DATABASE postgres TO smilingloans_app;
-- GRANT USAGE ON SCHEMA public TO smilingloans_app;
-- GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO smilingloans_app;
-- GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO smilingloans_app;
-- Revoke sensitive operations:
-- REVOKE DELETE ON audit_log FROM smilingloans_app;
-- REVOKE UPDATE ON audit_log FROM smilingloans_app;

-- ============================================================
-- ROW LEVEL SECURITY — Phase 4 AUTHZ-1 & AUTHZ-2
-- ============================================================

ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

-- NOTE: RLS policies are enforced here as DEFENSE-IN-DEPTH.
-- The primary auth enforcement is in Next.js middleware.
-- The Service Role Key bypasses RLS (by Supabase design),
-- so all API routes explicitly check auth BEFORE any DB call.

-- Employees can only read their own cases (using Supabase JWT claim)
CREATE POLICY employee_own_cases ON cases
  FOR SELECT
  USING (
    (current_setting('request.jwt.claims', TRUE)::jsonb->>'role') = 'employee'
    AND assigned_employee_id::text = (current_setting('request.jwt.claims', TRUE)::jsonb->>'sub')
  );

-- Admins and co-admins can see all cases
CREATE POLICY admin_all_cases ON cases
  FOR ALL
  USING (
    (current_setting('request.jwt.claims', TRUE)::jsonb->>'role') IN ('admin', 'coadmin')
  );

-- Customers can only see their own case
CREATE POLICY customer_own_case ON cases
  FOR SELECT
  USING (
    (current_setting('request.jwt.claims', TRUE)::jsonb->>'role') = 'customer'
    AND customer_id::text = (current_setting('request.jwt.claims', TRUE)::jsonb->>'sub')
  );

-- ============================================================
-- FUNCTION: auto-archive inactive cases
-- ============================================================
CREATE OR REPLACE FUNCTION archive_inactive_cases()
RETURNS void AS $$
DECLARE
  archive_days INTEGER;
BEGIN
  SELECT COALESCE(config_value::INTEGER, 180) INTO archive_days
  FROM system_config WHERE config_key = 'archive_after_days';

  -- Archive cases with no activity for N days
  INSERT INTO archived_cases (case_id, archived_reason)
  SELECT id, '180_day_inactivity'
  FROM cases
  WHERE
    is_archived = FALSE
    AND is_lost = FALSE
    AND stage != 'disbursed'
    AND last_activity_at < NOW() - (archive_days || ' days')::INTERVAL
  ON CONFLICT (case_id) DO NOTHING;

  -- Mark them archived
  UPDATE cases SET is_archived = TRUE, updated_at = NOW()
  WHERE id IN (
    SELECT case_id FROM archived_cases
    WHERE restored_at IS NULL
  );

END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- FUNCTION: auto-prioritize cases (P1/P2/P3/P4)
-- ============================================================
CREATE OR REPLACE FUNCTION calculate_case_priority(p_case_id UUID)
RETURNS priority_level AS $$
DECLARE
  has_recontact BOOLEAN;
  has_pending_followup BOOLEAN;
  days_since_activity INTEGER;
BEGIN
  -- P1: Customer re-contacted
  SELECT EXISTS(
    SELECT 1 FROM re_contact_requests
    WHERE case_id = p_case_id AND is_actioned = FALSE
  ) INTO has_recontact;

  IF has_recontact THEN RETURN 'p1'; END IF;

  -- P2: Bank offers shared, follow-up not done
  SELECT EXISTS(
    SELECT 1 FROM cases c
    JOIN bank_offers bo ON bo.case_id = c.id
    WHERE c.id = p_case_id
    AND bo.status = 'shared'
    AND c.stage = 'offers_ready'
  ) INTO has_pending_followup;

  IF has_pending_followup THEN RETURN 'p2'; END IF;

  -- P3: No call in 3+ days
  SELECT EXTRACT(DAY FROM NOW() - last_activity_at)::INTEGER
  INTO days_since_activity
  FROM cases WHERE id = p_case_id;

  IF days_since_activity >= 3 THEN RETURN 'p3'; END IF;

  RETURN 'p4';
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- FUNCTION: update updated_at timestamp
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to relevant tables
CREATE TRIGGER t_cases_updated BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER t_customers_updated BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER t_employees_updated BEFORE UPDATE ON employees FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER t_case_details_updated BEFORE UPDATE ON case_details FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- FUNCTION: update case last_activity_at whenever relevant tables change
-- ============================================================
CREATE OR REPLACE FUNCTION update_case_activity()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE cases SET last_activity_at = NOW() WHERE id = NEW.case_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER t_notes_activity AFTER INSERT ON case_notes FOR EACH ROW EXECUTE FUNCTION update_case_activity();
CREATE TRIGGER t_offers_activity AFTER INSERT OR UPDATE ON bank_offers FOR EACH ROW EXECUTE FUNCTION update_case_activity();
CREATE TRIGGER t_docs_activity AFTER INSERT OR UPDATE ON document_checklist FOR EACH ROW EXECUTE FUNCTION update_case_activity();

-- ============================================================
-- CLEANUP: purge expired OTPs and old rate limit windows
-- ============================================================
CREATE OR REPLACE FUNCTION cleanup_expired_data()
RETURNS void AS $$
BEGIN
  DELETE FROM otp_store WHERE expires_at < NOW();
  DELETE FROM otp_rate_limits WHERE window_start < NOW() - INTERVAL '1 day';
  DELETE FROM jwt_blacklist WHERE expires_at < NOW();
  DELETE FROM active_sessions WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- GRANTS SUMMARY (run after creating the app DB role)
-- ============================================================
-- The application should use a LIMITED role, NOT the service role key,
-- for all normal operations. Service role key is ONLY for migrations.
-- See Phase 4 AUTHZ-1 and SECRETS-1.
