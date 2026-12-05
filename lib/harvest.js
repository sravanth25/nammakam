// Component 1: the harvester. An enrolled parent sends a WhatsApp voice note in
// their own language; Gemini transcribes the audio natively; Claude turns the
// transcript into a structured, objection-indexed advocate record.
import Anthropic from '@anthropic-ai/sdk';
import { OBJECTION_KEYS } from './objections.js';
import { insertAdvocate, logWa } from './store.js';
import { fetchMedia } from './whatsapp.js';
import { MODEL } from './agent.js';

export async function transcribe({ base64, mime }) {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not set — cannot transcribe audio');
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: 'Transcribe this audio verbatim in its original language and script. Output only the transcript.' },
            { inline_data: { mime_type: mime, data: base64 } },
          ],
        }],
      }),
    },
  );
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || 'transcription failed');
  return j?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
}

const EXTRACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['parent_name', 'language', 'district', 'university', 'objections_had', 'story_summary', 'consent'],
  properties: {
    parent_name: { type: 'string' },
    student_name: { type: ['string', 'null'] },
    language: { type: 'string', enum: ['te', 'hi', 'ta', 'kn', 'ml', 'en'] },
    district: { type: 'string' },
    university: { type: 'string' },
    cohort_year: { type: ['integer', 'null'] },
    income_band: { type: ['string', 'null'] },
    objections_had: { type: 'array', items: { type: 'string', enum: OBJECTION_KEYS } },
    story_summary: { type: 'string', description: 'Faithful English summary, 40-70 words. No embellishment.' },
    consent: { type: 'boolean', description: 'True only if the parent clearly agrees to be contacted by other parents.' },
  },
};

export async function extractStory(transcript) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY not set — cannot structure the story');
  const client = new Anthropic();
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: EXTRACT_SCHEMA } },
    system:
      'You structure a NIAT parent voice note into a record for a parent-to-parent matching system. ' +
      'Extract only what the parent actually says. Never invent a university, a district or a placement. ' +
      'Set consent true only on a clear yes to being contacted by other parents.',
    messages: [{ role: 'user', content: `Voice note transcript:\n\n${transcript}` }],
  });
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

export async function harvestFromAudio({ mediaId, from }) {
  const media = await fetchMedia(mediaId);
  const transcript = await transcribe(media);
  await logWa({ direction: 'in', wa_from: from, kind: 'audio', body: transcript, media_id: mediaId });
  return harvestFromText({ transcript, from });
}

export async function harvestFromText({ transcript, from }) {
  const fields = await extractStory(transcript);
  const id = `adv_${(from || 'web').toString().slice(-4)}_${Date.now().toString(36).slice(-4)}`;
  const row = { id, ...fields, story_raw: transcript, whatsapp: from || null, consent_ts: fields.consent ? new Date().toISOString() : null };
  const saved = await insertAdvocate(row);
  return { advocate: saved, transcript, fields };
}
