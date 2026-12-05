// WhatsApp Cloud API. When WA_PHONE_NUMBER_ID and WA_ACCESS_TOKEN are set the
// message is really sent (a Meta test number works). When they are not, the
// envelope comes back with simulated: true and the UI labels it as simulated —
// it is never presented as a delivered message.
const GRAPH = 'https://graph.facebook.com/v21.0';

export function waConfigured() {
  return Boolean(process.env.WA_PHONE_NUMBER_ID && process.env.WA_ACCESS_TOKEN);
}

export async function sendWhatsApp({ to, text, label = '' }) {
  const base = { to: to || null, text, label, at: new Date().toISOString() };
  if (!waConfigured()) return { ...base, simulated: true, reason: 'WhatsApp env vars not set' };
  if (!to) return { ...base, simulated: true, reason: 'no recipient number on record' };
  const r = await fetch(`${GRAPH}/${process.env.WA_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) return { ...base, simulated: false, ok: false, status: r.status, error: json?.error?.message || 'send failed' };
  return { ...base, simulated: false, ok: true, wa_message_id: json?.messages?.[0]?.id || null };
}

export async function fetchMedia(mediaId) {
  if (!waConfigured()) throw new Error('WhatsApp not configured');
  const meta = await fetch(`${GRAPH}/${mediaId}`, {
    headers: { Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}` },
  }).then((r) => r.json());
  if (!meta?.url) throw new Error('no media url');
  const bin = await fetch(meta.url, { headers: { Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}` } });
  const buf = Buffer.from(await bin.arrayBuffer());
  return { mime: meta.mime_type || 'audio/ogg', base64: buf.toString('base64') };
}
