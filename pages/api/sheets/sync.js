import { requireAuth } from '../../../lib/auth';
import { syncAllToSheets, syncCasesToSheets, syncCustomersToSheets, syncBankOffersToSheets } from '../../../lib/sheets';
import { log } from '../../../lib/audit';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res, ['admin']);
  if (!actor) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { tab } = req.query;
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  try {
    const result = tab === 'cases' ? await syncCasesToSheets()
      : tab === 'customers' ? await syncCustomersToSheets()
      : tab === 'offers'    ? await syncBankOffersToSheets()
      : await syncAllToSheets();
    await log({ action: 'bulk_export', performedByRole: actor.role, performedById: actor.sub, performedByName: actor.name, afterState: result, ipAddress: ip, notes: `Sheets sync: ${tab||'all'}` });
    return res.status(200).json({ success: true, result });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
