import { requireAuth } from '../../../lib/auth';

export default async function handler(req, res) {
  const actor = await requireAuth(req, res);
  if (!actor) return;
  return res.status(200).json({
    id: actor.sub,
    role: actor.role,
    name: actor.name,
    phone: actor.phone,
  });
}
