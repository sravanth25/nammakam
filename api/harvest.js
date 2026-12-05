import { harvestFromText } from '../lib/harvest.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (!body.transcript) return res.status(400).json({ error: 'transcript required' });
    const out = await harvestFromText({ transcript: body.transcript, from: body.from || null });
    res.status(200).json({ ok: true, ...out });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
}
