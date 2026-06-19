import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { notifyCustomer, notifyEmployee, sendSMS } from '../../../lib/notifications';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin']);
  if (!actor) return;

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { case_id, target, channel, template_key, custom_message, vars } = req.body;
  if (!case_id) return res.status(400).json({ error: 'case_id required' });

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // Fetch case with customer and employee details
  const { data: caseData } = await db
    .from('cases')
    .select('*, customers(id, name, phone), employees:assigned_employee_id(name, phone)')
    .eq('id', case_id)
    .single();

  if (!caseData) return res.status(404).json({ error: 'Case not found' });

  // Employee can only notify on their own case
  if (actor.role === 'employee' && caseData.assigned_employee_id !== actor.sub) {
    return res.status(403).json({ error: 'Access denied' });
  }

  let result;
  const mergedVars = {
    name: caseData.customers?.name || '',
    loan_type: caseData.loan_type?.replace(/_/g, ' ') || '',
    case_id: caseData.case_number,
    ...(vars || {}),
  };

  if (target === 'customer' && caseData.customers?.phone) {
    result = await notifyCustomer({
      phone: caseData.customers.phone,
      templateKey: template_key,
      vars: mergedVars,
      channel: channel || 'both',
      caseId: case_id,
      customerId: caseData.customers.id,
    });
  } else if (target === 'employee' && caseData.employees?.phone) {
    result = await notifyEmployee({
      employeePhone: caseData.employees.phone,
      templateKey: template_key,
      vars: mergedVars,
    });
  } else if (target === 'custom_sms' && req.body.phone) {
    // Admin sending a custom SMS to any number
    if (actor.role !== 'admin') return res.status(403).json({ error: 'Only admin can send custom SMS' });
    result = await sendSMS({ phone: req.body.phone, templateKey: template_key, vars: mergedVars, caseId: case_id });
  } else {
    return res.status(400).json({ error: 'Invalid target or missing phone' });
  }

  await log({
    caseId: case_id,
    action: 'notification_sent',
    performedByRole: actor.role,
    performedById: actor.sub,
    performedByName: actor.name,
    afterState: { target, channel, template_key, result },
    ipAddress: ip,
  });

  return res.status(200).json({ success: true, result });
}
