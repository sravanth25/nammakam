// Broker actions on a proposed match: invite both sides on WhatsApp, then record
// the call outcome and hand the result back to the counsellor.
import { updateMatch, listMatches, listAdvocates, getLead, patchLead, logWa } from '../lib/store.js';
import { sendWhatsApp } from '../lib/whatsapp.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const { match_id, action, resolved } = body;
  try {
    const match = (await listMatches()).find((m) => String(m.id) === String(match_id));
    if (!match) return res.status(404).json({ error: 'match not found' });

    if (action === 'invite') {
      const lead = await getLead(match.lead_id);
      const advocate = (await listAdvocates()).find((a) => a.id === match.advocate_id);
      const sent = [];
      sent.push(await sendWhatsApp({ to: lead?.whatsapp, text: match.brief_parent, label: `parent:${lead?.parent_name}` }));
      sent.push(await sendWhatsApp({ to: advocate?.whatsapp, text: match.brief_advocate, label: `advocate:${advocate?.parent_name}` }));
      for (const s of sent) await logWa({ direction: 'out', wa_to: s.to, kind: 'text', body: s.text, raw: s });
      const updated = await updateMatch(match.id, { status: 'invited', invited_at: new Date().toISOString() });
      return res.status(200).json({ ok: true, match: updated, sent });
    }

    if (action === 'complete') {
      const updated = await updateMatch(match.id, {
        status: 'completed', completed_at: new Date().toISOString(), resolved: Boolean(resolved),
      });
      await patchLead(match.lead_id, {
        stage: resolved ? 'objection_resolved' : 'objection_open',
        outcome: resolved ? 'confirmed' : 'open',
      });
      return res.status(200).json({ ok: true, match: updated });
    }

    if (action === 'decline') {
      const updated = await updateMatch(match.id, { status: 'declined' });
      return res.status(200).json({ ok: true, match: updated });
    }
    return res.status(400).json({ error: `unknown action ${action}` });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
}
