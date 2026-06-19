import axios from 'axios';
import supabaseAdmin from './supabase';

// ─── Load config from DB ────────────────────────────────────
let _config = null;
async function getConfig() {
  if (_config) return _config;
  const db = supabaseAdmin();
  const { data } = await db.from('system_config').select('config_key, config_value');
  const cfg = {};
  (data || []).forEach((row) => { cfg[row.config_key] = row.config_value; });
  _config = cfg;
  return cfg;
}
export function clearConfigCache() { _config = null; }

// ─── Template engine ────────────────────────────────────────
function renderTemplate(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || '');
}

// ─── Get template from DB ───────────────────────────────────
async function getTemplate(key) {
  const db = supabaseAdmin();
  const { data } = await db
    .from('notification_templates')
    .select('*')
    .eq('template_key', key)
    .eq('is_active', true)
    .single();
  return data;
}

// ─── Log notification to DB ─────────────────────────────────
async function logNotification({ caseId, customerId, channel, templateId, message, status, metadata }) {
  const db = supabaseAdmin();
  await db.from('notifications').insert({
    case_id: caseId || null,
    customer_id: customerId || null,
    channel,
    template_id: templateId,
    message,
    status,
    metadata,
  });
}

// ─── Send SMS via MSG91 ─────────────────────────────────────
export async function sendSMS({ phone, templateKey, vars, caseId, customerId }) {
  const cfg = await getConfig();

  if (cfg.sms_enabled !== 'true') {
    await logNotification({ caseId, customerId, channel: 'sms', templateId: templateKey, message: '(disabled)', status: 'disabled' });
    return { sent: false, reason: 'sms_disabled' };
  }

  if (!cfg.msg91_api_key || !cfg.msg91_sender_id) {
    return { sent: false, reason: 'msg91_not_configured' };
  }

  const template = await getTemplate(templateKey);
  const message = template ? renderTemplate(template.body, vars) : (vars.message || '');

  // Phase 4 DATA-4: trim sensitive details from preview-visible portion
  const cleanMessage = message.substring(0, 160);

  try {
    const res = await axios.post(
      'https://control.msg91.com/api/v5/flow/',
      {
        template_id: cfg.msg91_sms_template_id,
        sender: cfg.msg91_sender_id,
        short_url: '0',
        mobiles: `91${phone.replace(/^(\+91|91)/, '')}`,
        VAR1: cleanMessage,
      },
      {
        headers: {
          authkey: cfg.msg91_api_key,
          'Content-Type': 'application/json',
        },
        timeout: 8000,
      }
    );

    await logNotification({ caseId, customerId, channel: 'sms', templateId: templateKey, message: cleanMessage, status: 'sent', metadata: res.data });
    return { sent: true };
  } catch (err) {
    const reason = err.response?.data || err.message;
    await logNotification({ caseId, customerId, channel: 'sms', templateId: templateKey, message: cleanMessage, status: 'failed', metadata: { error: String(reason) } });
    return { sent: false, reason };
  }
}

// ─── Send OTP via MSG91 ─────────────────────────────────────
export async function sendOTP(phone, otp) {
  const cfg = await getConfig();

  if (!cfg.msg91_api_key || !cfg.msg91_otp_template_id) {
    // Dev fallback: log OTP to console
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[DEV OTP] Phone: ${phone} OTP: ${otp}`);
      return { sent: true, dev: true };
    }
    return { sent: false, reason: 'msg91_not_configured' };
  }

  try {
    const cleanPhone = phone.replace(/^(\+91|91)/, '');
    const res = await axios.get(
      `https://control.msg91.com/api/v5/otp?template_id=${cfg.msg91_otp_template_id}&mobile=91${cleanPhone}&authkey=${cfg.msg91_api_key}&otp=${otp}`,
      { timeout: 8000 }
    );
    return { sent: true, response: res.data };
  } catch (err) {
    console.error('MSG91 OTP error:', err.response?.data || err.message);
    return { sent: false, reason: err.response?.data || err.message };
  }
}

// ─── Send WhatsApp message via Meta Business API ─────────────
export async function sendWhatsApp({ phone, templateKey, vars, caseId, customerId }) {
  const cfg = await getConfig();

  if (cfg.whatsapp_enabled !== 'true') {
    return { sent: false, reason: 'whatsapp_disabled' };
  }

  if (!cfg.whatsapp_access_token || !cfg.whatsapp_phone_number_id) {
    return { sent: false, reason: 'whatsapp_not_configured' };
  }

  const template = await getTemplate(templateKey);
  if (!template) return { sent: false, reason: 'template_not_found' };

  const message = renderTemplate(template.body, vars);
  const cleanPhone = `91${phone.replace(/^(\+91|91)/, '')}`;

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v20.0/${cfg.whatsapp_phone_number_id}/messages`,
      {
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'text',
        text: { body: message },
      },
      {
        headers: {
          Authorization: `Bearer ${cfg.whatsapp_access_token}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );

    await logNotification({ caseId, customerId, channel: 'whatsapp', templateId: templateKey, message, status: 'sent', metadata: res.data });
    return { sent: true };
  } catch (err) {
    const reason = err.response?.data || err.message;
    await logNotification({ caseId, customerId, channel: 'whatsapp', templateId: templateKey, message, status: 'failed', metadata: { error: String(reason) } });
    return { sent: false, reason };
  }
}

// ─── Notify customer via configured channels ─────────────────
export async function notifyCustomer({ phone, templateKey, vars, channel = 'both', caseId, customerId }) {
  const results = {};
  if (channel === 'whatsapp' || channel === 'both') {
    results.whatsapp = await sendWhatsApp({ phone, templateKey, vars, caseId, customerId });
  }
  if (channel === 'sms' || channel === 'both') {
    results.sms = await sendSMS({ phone, templateKey, vars, caseId, customerId });
  }
  return results;
}

// ─── Notify an employee via SMS ──────────────────────────────
export async function notifyEmployee({ employeePhone, templateKey, vars }) {
  return sendSMS({ phone: employeePhone, templateKey, vars });
}
