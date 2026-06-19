import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';
import { notifyCustomer } from '../../../lib/notifications';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin', 'coadmin', 'employee', 'docboy']);
  if (!actor) return;

  const db = supabaseAdmin();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();

  // ═══════════════════════════════════════════════════════════
  // GET — DocBoy: own tasks; others: filtered by case/date
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET') {
    const { case_id, doc_boy_id, date, upcoming } = req.query;

    let query = db
      .from('collection_tasks')
      .select(`
        id, collection_address, collection_date, time_slot, is_collected,
        collected_at, notes, reminder_sent, created_at,
        cases(id, case_number, customers(name, phone)),
        doc_boys:doc_boy_id(id, name, phone)
      `)
      .order('collection_date', { ascending: true });

    if (actor.role === 'docboy') {
      query = query.eq('doc_boy_id', actor.sub);
    } else {
      if (case_id)    query = query.eq('case_id', case_id);
      if (doc_boy_id) query = query.eq('doc_boy_id', doc_boy_id);
    }

    if (date)     query = query.eq('collection_date', date);
    if (upcoming === 'true') query = query.gte('collection_date', new Date().toISOString().split('T')[0]).eq('is_collected', false);

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json(data);
  }

  // ═══════════════════════════════════════════════════════════
  // POST — Schedule a collection task
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'POST') {
    if (!['admin', 'coadmin', 'employee'].includes(actor.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { case_id, doc_boy_id, collection_address, collection_date, time_slot, notes } = req.body;
    if (!case_id || !doc_boy_id || !collection_address || !collection_date || !time_slot) {
      return res.status(400).json({ error: 'All fields required: case_id, doc_boy_id, collection_address, collection_date, time_slot' });
    }

    // Check doc boy not on holiday
    const { data: holiday } = await db
      .from('holiday_schedules')
      .select('id')
      .eq('person_type', 'docboy')
      .eq('person_id', doc_boy_id)
      .eq('unavailable_date', collection_date)
      .single();

    if (holiday) {
      return res.status(409).json({ error: 'Doc Boy is unavailable on this date' });
    }

    const { data: task, error } = await db
      .from('collection_tasks')
      .insert({ case_id, doc_boy_id, collection_address, collection_date, time_slot, notes: notes?.trim(), created_by: actor.sub })
      .select('*, cases(customers(name, phone))')
      .single();

    if (error) return res.status(500).json({ error: error.message });

    // Update case stage
    await db.from('cases').update({ stage: 'doc_collection_scheduled', last_activity_at: new Date().toISOString() }).eq('id', case_id);

    // Notify customer
    const customer = task.cases?.customers;
    if (customer?.phone) {
      const { data: docBoy } = await db.from('doc_boys').select('name, phone').eq('id', doc_boy_id).single();
      await notifyCustomer({
        phone: customer.phone,
        templateKey: 'doc_collection_scheduled',
        vars: {
          doc_boy_name: docBoy?.name || 'our executive',
          date: new Date(collection_date).toLocaleDateString('en-IN'),
          time_slot: time_slot.charAt(0).toUpperCase() + time_slot.slice(1),
          doc_boy_phone: docBoy?.phone || '',
        },
        caseId: case_id,
      });
    }

    await log({ caseId: case_id, action: 'doc_collected', performedByRole: actor.role, performedById: actor.sub, performedByName: actor.name, afterState: { doc_boy_id, collection_date, time_slot }, ipAddress: ip });
    return res.status(201).json(task);
  }

  // ═══════════════════════════════════════════════════════════
  // PATCH — Mark collected or update
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'PATCH') {
    const { task_id, is_collected, notes } = req.body;
    if (!task_id) return res.status(400).json({ error: 'task_id required' });

    const { data: task } = await db.from('collection_tasks').select('*, cases(customer_id, customers(phone, name))').eq('id', task_id).single();
    if (!task) return res.status(404).json({ error: 'Task not found' });

    // DocBoy can only update their own tasks
    if (actor.role === 'docboy' && task.doc_boy_id !== actor.sub) {
      return res.status(403).json({ error: 'Not your task' });
    }

    const updates = {};
    if (is_collected !== undefined) { updates.is_collected = is_collected; updates.collected_at = new Date().toISOString(); }
    if (notes !== undefined) updates.notes = notes;

    await db.from('collection_tasks').update(updates).eq('id', task_id);

    if (is_collected) {
      await db.from('cases').update({ stage: 'docs_collected', last_activity_at: new Date().toISOString() }).eq('id', task.case_id);

      if (task.cases?.customers?.phone) {
        const { data: docBoy } = await db.from('doc_boys').select('name').eq('id', task.doc_boy_id).single();
        await notifyCustomer({
          phone: task.cases.customers.phone,
          templateKey: 'docs_collected',
          vars: { doc_boy_name: docBoy?.name || 'our executive' },
          caseId: task.case_id,
        });
      }
    }

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
