import { requireAuth } from '../../../lib/auth';
import supabaseAdmin from '../../../lib/supabase';
import { log } from '../../../lib/audit';
import { sanitizeCsvCell } from '../../../lib/cases';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['employee', 'coadmin', 'admin']);
  if (!actor) return;

  const db = supabaseAdmin();

  // ═══════════════════════════════════════════════════════════
  // GET /api/cases — list cases with filters
  // ═══════════════════════════════════════════════════════════
  if (req.method === 'GET') {
    const {
      stage, priority, is_lost, is_archived = 'false',
      employee_id, page = '1', limit = '20',
      search, export: doExport,
    } = req.query;

    let query = db
      .from('cases')
      .select(`
        id, case_number, stage, priority, loan_type, loan_amount_required,
        is_lost, is_archived, last_activity_at, created_at,
        customers!inner(id, name, phone, city),
        employees:assigned_employee_id(id, name),
        doc_boys:assigned_docboy_id(id, name)
      `, { count: 'exact' });

    // Employee can only see their own cases
    if (actor.role === 'employee') {
      query = query.eq('assigned_employee_id', actor.sub);
    } else if (employee_id) {
      query = query.eq('assigned_employee_id', employee_id);
    }

    // Filters
    if (stage)       query = query.eq('stage', stage);
    if (priority)    query = query.eq('priority', priority);
    if (is_lost)     query = query.eq('is_lost', is_lost === 'true');
    query = query.eq('is_archived', is_archived === 'true');

    // Search by customer name or phone or case number
    if (search) {
      query = query.or(
        `case_number.ilike.%${search}%,customers.name.ilike.%${search}%,customers.phone.ilike.%${search}%`
      );
    }

    query = query.order('priority', { ascending: true })
                 .order('last_activity_at', { ascending: false });

    // ── CSV Export (Phase 4 AUDIT-1 — log all exports) ────────
    if (doExport === 'csv' && ['admin', 'coadmin'].includes(actor.role)) {
      const { data: allCases } = await query;

      await log({
        action: 'bulk_export',
        performedByRole: actor.role,
        performedById: actor.sub,
        performedByName: actor.name,
        notes: `CSV export of ${allCases?.length} cases`,
      });

      const rows = [
        ['Case #', 'Customer', 'Phone', 'City', 'Stage', 'Priority', 'Loan Type', 'Amount', 'Employee', 'Created'],
        ...(allCases || []).map((c) => [
          sanitizeCsvCell(c.case_number),
          sanitizeCsvCell(c.customers?.name),
          sanitizeCsvCell(c.customers?.phone),
          sanitizeCsvCell(c.customers?.city),
          sanitizeCsvCell(c.stage),
          sanitizeCsvCell(c.priority?.toUpperCase()),
          sanitizeCsvCell(c.loan_type),
          sanitizeCsvCell(c.loan_amount_required),
          sanitizeCsvCell(c.employees?.name),
          sanitizeCsvCell(new Date(c.created_at).toLocaleDateString('en-IN')),
        ]),
      ];

      const csv = rows.map((r) => r.join(',')).join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="smilingloans-cases-${Date.now()}.csv"`);
      return res.status(200).send(csv);
    }

    // ── Paginated JSON response ────────────────────────────────
    const pageNum = Math.max(1, parseInt(page));
    const pageSize = Math.min(100, Math.max(1, parseInt(limit)));
    const from = (pageNum - 1) * pageSize;
    query = query.range(from, from + pageSize - 1);

    const { data, count, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    return res.status(200).json({
      cases: data,
      total: count,
      page: pageNum,
      pages: Math.ceil((count || 0) / pageSize),
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
