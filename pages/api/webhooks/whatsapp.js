import supabaseAdmin from '../../../lib/supabase';
import { notifyCustomer } from '../../../lib/notifications';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  // ── Phase 4 WEBHOOK-1: Verify WhatsApp webhook signature ──
  if (req.method === 'GET') {
    const db = supabaseAdmin();
    const { data: cfg } = await db
      .from('system_config')
      .select('config_value')
      .eq('config_key', 'whatsapp_webhook_verify_token')
      .single();

    const VERIFY_TOKEN = cfg?.config_value || process.env.WHATSAPP_VERIFY_TOKEN;
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('[WhatsApp] Webhook verified');
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: 'Verification failed' });
  }

  // ── POST: Receive incoming WhatsApp messages ──────────────
  if (req.method === 'POST') {
    const body = req.body;

    // Acknowledge Meta immediately (must respond within 5s)
    res.status(200).json({ status: 'received' });

    // Process asynchronously
    setImmediate(() => processWebhook(body).catch(console.error));
    return;
  }

  return res.status(405).json({ error: 'Method not allowed' });
}

async function processWebhook(body) {
  try {
    const db = supabaseAdmin();
    if (!body?.entry?.[0]?.changes) return;

    for (const entry of body.entry) {
      for (const change of entry.changes) {
        if (change.field !== 'messages') continue;
        const value = change.value;
        if (!value?.messages?.length) continue;

        for (const msg of value.messages) {
          const fromPhone = msg.from; // e.g. "919876543210"
          const messageText = msg.text?.body || msg.button?.text || '';
          const cleanPhone = fromPhone.replace(/^91/, '');

          // ── Check if known customer ───────────────────────────
          const { data: customer } = await db
            .from('customers')
            .select('id, name')
            .eq('phone', cleanPhone)
            .single();

          if (customer) {
            // Check for active case
            const { data: activeCase } = await db
              .from('cases')
              .select('id, case_number, stage')
              .eq('customer_id', customer.id)
              .eq('is_archived', false)
              .eq('is_lost', false)
              .order('created_at', { ascending: false })
              .limit(1)
              .single();

            if (activeCase) {
              // Flag as re-contact P1
              await db.from('re_contact_requests').insert({
                case_id: activeCase.id,
                customer_id: customer.id,
                channel: 'whatsapp',
                reason: `WhatsApp message: "${messageText.substring(0, 200)}"`,
              });
              await db.from('cases').update({ priority: 'p1', last_activity_at: new Date().toISOString() }).eq('id', activeCase.id);

              await log({ caseId: activeCase.id, action: 're_contact_logged', notes: `WhatsApp inbound from ${cleanPhone}: ${messageText.substring(0, 100)}` });
            } else {
              // Submit as new case via WhatsApp source
              await db.from('cases').insert({
                customer_id: customer.id,
                source: 'whatsapp',
                stage: 'inquiry_submitted',
                priority: 'p4',
              });
            }
          } else {
            // New contact via WhatsApp — create customer stub
            const { data: newCustomer } = await db
              .from('customers')
              .insert({
                phone: cleanPhone,
                consent_given: true,
                consent_at: new Date().toISOString(),
              })
              .select('id')
              .single();

            if (newCustomer) {
              await db.from('cases').insert({
                customer_id: newCustomer.id,
                source: 'whatsapp',
                stage: 'inquiry_submitted',
                priority: 'p4',
              });
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('[WEBHOOK PROCESS ERROR]', err);
  }
}
