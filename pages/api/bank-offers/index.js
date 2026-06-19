import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';
import { notifyCustomer, notifyEmployee } from '../../../lib/notifications';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['coadmin', 'admin', 'employee']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // ═══════════════════════════════════════════════════════════
  // GET /api/bank-offers?case_id=xxx
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET') {
    const { case_id } = req.query;
    if (!case_id) return res.status(400).json({ error: 'case_id required' });

    // Employee: verify case is theirs
    if (actor.role === 'employee') {
      const { data: c } = await db.from('cases').select('assigned_employee_id').eq('id', case_id).single();
      if (!c || c.assigned_employee_id !== actor.sub) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }

    const { data, error } = await db
      .from('bank_offers')
      .select('*')
      .eq('case_id', case_id)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  // ═══════════════════════════════════════════════════════════
  // POST /api/bank-offers — add a new offer (coadmin/admin only)
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST') {
    if (!['coadmin', 'admin'].includes(actor.role)) {
      return res.status(403).json({ error: 'Only co-admin or admin can add bank offers' });
    }

    const { case_id, bank_name, interest_rate, max_loan_amount, tenure_months, processing_fee, special_conditions } = req.body;

    if (!case_id || !bank_name) {
      return res.status(400).json({ error: 'case_id and bank_name are required' });
    }

    const { data: offer, error } = await db
      .from('bank_offers')
      .insert({
        case_id,
        bank_name: bank_name.trim(),
        interest_rate: interest_rate ? parseFloat(interest_rate) : null,
        max_loan_amount: max_loan_amount ? parseInt(max_loan_amount) : null,
        tenure_months: tenure_months ? parseInt(tenure_months) : null,
        processing_fee: processing_fee ? parseInt(processing_fee) : null,
        special_conditions: special_conditions?.trim() || null,
        status: 'proposed',
        added_by_coadmin: actor.sub,
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    await log({
      caseId: case_id,
      action: 'bank_offer_added',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { bank_name, interest_rate, max_loan_amount },
      ipAddress: ip,
    });

    return res.status(201).json(offer);
  }

  // ═══════════════════════════════════════════════════════════
  // PATCH /api/bank-offers — update status and notify customer
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'PATCH') {
    if (!['coadmin', 'admin'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { offer_id, status, notify_customer = false } = req.body;
    if (!offer_id || !status) return res.status(400).json({ error: 'offer_id and status required' });

    const { data: offer } = await db
      .from('bank_offers')
      .select('*, cases(id, customers(name, phone), assigned_employee_id, employees:assigned_employee_id(phone))')
      .eq('id', offer_id)
      .single();

    if (!offer) return res.status(404).json({ error: 'Offer not found' });

    await db.from('bank_offers').update({
      status,
      notified_at: notify_customer ? new Date().toISOString() : undefined,
    }).eq('id', offer_id);

    // When offers are shared with customer
    if (status === 'shared' && notify_customer && offer.cases?.customers?.phone) {
      // Update case stage to offers_ready
      await db.from('cases').update({
        stage: 'offers_ready',
        last_activity_at: new Date().toISOString(),
      }).eq('id', offer.case_id);

      // Notify customer
      await notifyCustomer({
        phone: offer.cases.customers.phone,
        templateKey: 'bank_offers_ready',
        vars: { name: offer.cases.customers.name || '' },
        caseId: offer.case_id,
        customerId: offer.cases.customer_id,
      });

      // Notify employee
      if (offer.cases?.employees?.phone) {
        await notifyEmployee({
          employeePhone: offer.cases.employees.phone,
          templateKey: 'emp_bank_offers_added',
          vars: { customer_name: offer.cases.customers.name || 'customer' },
        });
      }
    }

    await log({
      caseId: offer.case_id,
      action: 'bank_offer_added',
      performedByRole: actor.role,
      performedById: actor.sub,
      performedByName: actor.name,
      afterState: { offer_id, status, notified: notify_customer },
      ipAddress: ip,
    });

    return res.status(200).json({ success: true });
  }

  // ═══════════════════════════════════════════════════════════
  // DELETE /api/bank-offers — remove an offer
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'DELETE') {
    if (!['coadmin', 'admin'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { offer_id } = req.body;
    await db.from('bank_offers').delete().eq('id', offer_id);
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
