import supabaseAdmin from '../../../lib/supabase';
import { notifyCustomer, notifyEmployee } from '../../../lib/notifications';
import { autoAssignEmployee } from '../../../lib/cases';
import { log } from '../../../lib/audit';
import { checkFormRateLimit } from '../../../lib/rateLimiter';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const {
    name, phone, email, loanType, loanAmount, city,
    source = 'contact_form', // 'contact_form' | 'whatsapp' | 'schedule_call'
    consent = false,
    preferredDate, preferredTime, // for schedule_call
  } = req.body;

  // ── Validate required fields ───────────────────────────────
  if (!phone || !/^[6-9]\d{9}$/.test(phone.replace(/^(\+91|91)/, ''))) {
    return res.status(400).json({ error: 'Valid Indian mobile number is required' });
  }
  if (!name || name.trim().length < 2) {
    return res.status(400).json({ error: 'Name is required' });
  }
  if (!consent) {
    return res.status(400).json({ error: 'Consent is required to process your enquiry' });
  }

  const cleanPhone = phone.replace(/^(\+91|91)/, '');
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress;

  // ── Rate limit ─────────────────────────────────────────────
  const rateCheck = await checkFormRateLimit(cleanPhone, ip);
  if (!rateCheck.allowed) {
    return res.status(429).json({ error: 'Too many submissions. Please try again later.' });
  }

  const db = supabaseAdmin();

  try {
    // ── Upsert customer ────────────────────────────────────────
    let customerId;
    const { data: existing } = await db
      .from('customers')
      .select('id')
      .eq('phone', cleanPhone)
      .single();

    if (existing) {
      customerId = existing.id;
      await db.from('customers').update({
        name: name.trim(),
        email: email?.trim() || undefined,
        city: city?.trim() || undefined,
        consent_given: true,
        consent_at: new Date().toISOString(),
      }).eq('id', customerId);
    } else {
      const { data: newCustomer, error: custErr } = await db
        .from('customers')
        .insert({
          phone: cleanPhone,
          name: name.trim(),
          email: email?.trim() || null,
          city: city?.trim() || null,
          consent_given: true,
          consent_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (custErr) throw new Error('Failed to create customer: ' + custErr.message);
      customerId = newCustomer.id;
    }

    // ── Check if this customer already has an active case ─────
    const { data: activeCase } = await db
      .from('cases')
      .select('id, stage, case_number')
      .eq('customer_id', customerId)
      .eq('is_archived', false)
      .eq('is_lost', false)
      .neq('stage', 'disbursed')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (activeCase) {
      // Re-contact: flag existing case as P1
      await db.from('re_contact_requests').insert({
        case_id: activeCase.id,
        customer_id: customerId,
        channel: source,
        reason: `Customer re-submitted inquiry (${source})`,
      });

      await db.from('cases').update({ priority: 'p1', last_activity_at: new Date().toISOString() }).eq('id', activeCase.id);

      await log({
        caseId: activeCase.id,
        action: 're_contact_logged',
        notes: `Customer re-submitted via ${source} — flagged P1`,
        ipAddress: ip,
      });

      await notifyCustomer({
        phone: cleanPhone,
        templateKey: 'case_created_form',
        vars: { name: name.trim(), loan_type: loanType || 'home loan', case_id: activeCase.case_number },
        caseId: activeCase.id,
        customerId,
      });

      return res.status(200).json({
        success: true,
        message: 'Your enquiry has been updated. Our advisor will contact you shortly.',
        caseNumber: activeCase.case_number,
        returning: true,
      });
    }

    // ── Create new case ────────────────────────────────────────
    const { data: newCase, error: caseErr } = await db
      .from('cases')
      .insert({
        customer_id: customerId,
        source,
        loan_type: loanType || 'home_loan',
        loan_amount_required: loanAmount ? parseInt(loanAmount) : null,
        stage: 'inquiry_submitted',
        priority: 'p4',
      })
      .select('id, case_number')
      .single();

    if (caseErr) throw new Error('Failed to create case: ' + caseErr.message);

    await log({
      caseId: newCase.id,
      action: 'case_created',
      notes: `Submitted via ${source}`,
      ipAddress: ip,
      afterState: { source, loanType, loanAmount },
    });

    // ── Send customer confirmation ─────────────────────────────
    const templateMap = {
      contact_form:   'case_created_form',
      schedule_call:  'case_created_schedule',
      whatsapp:       'case_created_whatsapp',
    };
    await notifyCustomer({
      phone: cleanPhone,
      templateKey: templateMap[source] || 'case_created_form',
      vars: {
        name: name.trim(),
        loan_type: loanType || 'home loan',
        case_id: newCase.case_number,
        amount: loanAmount ? `₹${(loanAmount / 100000).toFixed(0)}L` : '',
      },
      caseId: newCase.id,
      customerId,
    });

    // ── Auto-assign to employee ────────────────────────────────
    const { data: autoAssign } = await db
      .from('system_config')
      .select('config_value')
      .eq('config_key', 'auto_assign_cases')
      .single();

    if (autoAssign?.config_value === 'true') {
      await autoAssignEmployee(newCase.id);
    }

    return res.status(201).json({
      success: true,
      message: 'Enquiry submitted successfully. Our advisor will contact you within 24 hours.',
      caseNumber: newCase.case_number,
    });
  } catch (err) {
    console.error('[CASE SUBMIT ERROR]', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again or call us directly.' });
  }
}
