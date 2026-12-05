// Meta Cloud API webhook. GET verifies the subscription, POST receives inbound
// messages. An inbound voice note from a consented advocate parent is the entry
// point of the harvester.
import { logWa } from '../lib/store.js';
import { harvestFromAudio } from '../lib/harvest.js';

export const config = { api: { bodyParser: true } };

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token && token === process.env.WA_VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('verification failed');
  }

  if (req.method !== 'POST') return res.status(405).end();
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const msgs = body?.entry?.flatMap((e) => e.changes || []).flatMap((c) => c.value?.messages || []) || [];
    for (const m of msgs) {
      await logWa({
        direction: 'in', wa_from: m.from, kind: m.type,
        body: m.text?.body || null, media_id: m.audio?.id || m.voice?.id || null, raw: m,
      });
      const mediaId = m.audio?.id || m.voice?.id;
      if (mediaId) harvestFromAudio({ mediaId, from: m.from }).catch(() => {});
    }
    // Meta retries on any non-200, so acknowledge fast and work asynchronously.
    res.status(200).json({ received: msgs.length });
  } catch (err) {
    res.status(200).json({ received: 0, error: String(err.message || err) });
  }
}
