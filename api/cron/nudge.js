// Vercel cron, every 6 hours: any match invited more than 48h ago with no call
// completed is handed back to a counsellor rather than left to rot.
import { listMatches, updateMatch, patchLead } from '../../lib/store.js';

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const cutoff = Date.now() - 48 * 3600 * 1000;
  const stale = (await listMatches()).filter(
    (m) => m.status === 'invited' && m.invited_at && new Date(m.invited_at).getTime() < cutoff,
  );
  for (const m of stale) {
    await updateMatch(m.id, { status: 'declined' });
    await patchLead(m.lead_id, { stage: 'escalated' });
  }
  res.status(200).json({ ok: true, escalated: stale.length });
}
