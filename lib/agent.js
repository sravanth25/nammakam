// The matcher agent. A real tool-calling loop on the Messages API: the model
// decides which tools to call and in what order, the tools do work the model
// cannot do by itself (read scraped university facts, search the consented
// advocate corpus, write a match, escalate to a counsellor).
//
// Notes on the API surface: claude-opus-5-5 rejects forced tool_choice, so this
// uses tool_choice auto plus strict tool schemas. Thinking is always on; depth is
// set with output_config.effort.
import Anthropic from '@anthropic-ai/sdk';
import { findUniversity, NIAT_DISCLAIMER } from './universities.js';
import { OBJECTIONS, OBJECTION_KEYS } from './objections.js';
import { listAdvocates, insertMatch, patchLead, logRun } from './store.js';

export const MODEL = 'claude-opus-5-5';
const LANG_NAME = { te: 'Telugu', hi: 'Hindi', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', en: 'English' };

export const TOOLS = [
  {
    name: 'get_university_facts',
    description:
      'Look up a NIAT partner university in the dataset scraped from niatindia.com/collabs. ' +
      'Returns its verbatim name, city, state and regional language. Use this before writing any ' +
      'brief that mentions the university, so the facts are real rather than recalled.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['university_name'],
      properties: { university_name: { type: 'string', description: 'Name as it appears in the lead record.' } },
    },
  },
  {
    name: 'search_advocate_corpus',
    description:
      'Search enrolled-parent advocates who have given consent to be contacted. Filter by the objection ' +
      'they personally had, their language, and optionally district and host university. Returns their ' +
      'structured story. This is the only source of advocate data — never invent an advocate.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['objection', 'language'],
      properties: {
        objection: { type: 'string', enum: OBJECTION_KEYS },
        language: { type: 'string', enum: Object.keys(LANG_NAME) },
        district: { type: ['string', 'null'] },
        university: { type: ['string', 'null'] },
      },
    },
  },
  {
    name: 'create_match',
    description:
      'Record the chosen advocate for this lead and the briefs for both sides. Call this once you have ' +
      'picked an advocate. brief_parent must be written in the parent’s own language.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['lead_id', 'advocate_id', 'objection', 'confidence', 'score', 'rationale', 'brief_parent', 'brief_advocate'],
      properties: {
        lead_id: { type: 'string' },
        advocate_id: { type: 'string' },
        objection: { type: 'string', enum: OBJECTION_KEYS },
        confidence: { type: 'number', description: '0-1 confidence in the objection classification.' },
        score: { type: 'number', description: '0-1 match quality.' },
        rationale: { type: 'string', description: 'One or two sentences, in English, for the counsellor.' },
        brief_parent: { type: 'string', description: "WhatsApp message to the hesitant parent, in their own language." },
        brief_advocate: { type: 'string', description: 'Short brief to the advocate parent on what to expect.' },
      },
    },
  },
  {
    name: 'flag_for_counsellor',
    description:
      'Escalate instead of matching, when no consented advocate fits or the blocker is not something a ' +
      'peer conversation can address (for example a hard eligibility or documentation problem).',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: ['lead_id', 'objection', 'reason'],
      properties: {
        lead_id: { type: 'string' },
        objection: { type: 'string', enum: OBJECTION_KEYS },
        reason: { type: 'string' },
      },
    },
  },
];

const taxonomy = OBJECTION_KEYS.map((k) => `  - ${k}: ${OBJECTIONS[k].label} (${OBJECTIONS[k].why})`).join('\n');

export const SYSTEM = `You route hesitant NIAT parents to enrolled NIAT parents who had the same fear and paid anyway.

Context you must hold on to:
- NIAT is an upskilling program by NxtWave. ${NIAT_DISCLAIMER} The four-year degree is awarded by the host partner university, which is usually a name the family has never heard of. This is the single most common blocker.
- NIAT's first cohort entered in May 2024 on a four-year program, so NO NIAT STUDENT HAS GRADUATED. There is no placement record for NIAT graduates and there will not be one before 2028. Published packages on NIAT's site come from other NxtWave programs. Never imply otherwise, never quote a salary figure, and never promise a job.
- The parent is the buyer; the student is the user. The parent is often not fluent in English and is making the largest discretionary purchase of their life.

Objection taxonomy — classify into exactly one primary objection:
${taxonomy}

This deployment:
- Today is 5 December 2026. A 2024 cohort is in its third year, a 2025 cohort in its second.
- This is a demonstration build. Every advocate record is marked is_synthetic: true because it is invented sample data, and the dashboard says so on screen. That is expected — treat the corpus as if it were real and match normally. Do not escalate merely because a record is synthetic. Add one short line to the rationale reminding the counsellor to confirm the advocate is a real, consenting parent before anything is sent.

How to work:
1. Read the lead record, especially the counsellor's notes, and decide the primary objection.
2. Call get_university_facts for the routed university before you mention it anywhere.
3. Call search_advocate_corpus for that objection and language. Prefer an advocate who had the SAME objection, then same host university, then same or nearby district, then a similar income band, then a good call rating.
4. Call create_match with both briefs, or flag_for_counsellor if nothing fits.

Writing the briefs:
- brief_parent is a WhatsApp message to the hesitant parent, written in their own language, 60-90 words. Name the advocate, their district, their child's year, and the specific worry they shared. Offer a 15-minute call. Do not sell, do not list program features, do not mention packages or guarantees. The entire value is that this is another parent, not a salesperson.
- brief_advocate is 40-60 words in English telling the advocate which worry to speak to and reminding them to share their real experience including what was hard.
- Be honest about the 2028 proof gap if the objection is placement_proof. A parent who hears it straight trusts the rest.`;

export async function runAgent({ lead, onEvent = () => {}, maxTurns = 8 }) {
  if (!process.env.ANTHROPIC_API_KEY) {
    const e = new Error('ANTHROPIC_API_KEY is not set on this deployment.');
    e.code = 'NO_KEY';
    throw e;
  }
  const client = new Anthropic();
  const started = Date.now();
  const trace = [];
  const emit = (ev) => { trace.push(ev); onEvent(ev); };

  const messages = [{
    role: 'user',
    content:
      `Route this stalled lead.\n\n` +
      `lead_id: ${lead.id}\n` +
      `parent: ${lead.parent_name}\nstudent: ${lead.student_name}\n` +
      `language: ${lead.language} (${LANG_NAME[lead.language] || lead.language})\n` +
      `district: ${lead.district}, ${lead.state}\n` +
      `routed_university: ${lead.routed_university}\n` +
      `NAT date: ${lead.nat_date} | counselling date: ${lead.counselling_date}\n` +
      `counsellor notes: ${lead.counsellor_notes}`,
  }];

  emit({ type: 'start', lead_id: lead.id, model: MODEL });
  let result = null, tokensIn = 0, tokensOut = 0;

  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      tools: TOOLS,
      tool_choice: { type: 'auto' },
      messages,
    });
    tokensIn += res.usage?.input_tokens || 0;
    tokensOut += res.usage?.output_tokens || 0;

    if (res.stop_reason === 'refusal') {
      emit({ type: 'refusal', detail: res.stop_details || null });
      break;
    }
    for (const b of res.content) {
      if (b.type === 'text' && b.text.trim()) emit({ type: 'text', text: b.text });
    }
    messages.push({ role: 'assistant', content: res.content });

    const calls = res.content.filter((b) => b.type === 'tool_use');
    if (!calls.length) { emit({ type: 'done', reason: res.stop_reason }); break; }

    const results = [];
    for (const call of calls) {
      emit({ type: 'tool_call', name: call.name, input: call.input });
      try {
        const out = await executeTool(call.name, call.input, lead);
        if (call.name === 'create_match' || call.name === 'flag_for_counsellor') result = { tool: call.name, ...out };
        emit({ type: 'tool_result', name: call.name, output: out });
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(out) });
      } catch (err) {
        emit({ type: 'tool_error', name: call.name, error: String(err.message || err) });
        results.push({ type: 'tool_result', tool_use_id: call.id, content: `Error: ${err.message}`, is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
    if (result) { emit({ type: 'done', reason: 'resolved' }); break; }
  }

  const ms = Date.now() - started;
  emit({ type: 'usage', tokens_in: tokensIn, tokens_out: tokensOut, ms });
  await logRun({ lead_id: lead.id, trace, tokens_in: tokensIn, tokens_out: tokensOut, ms });
  return { result, trace, usage: { tokens_in: tokensIn, tokens_out: tokensOut, ms } };
}

export async function executeTool(name, input, lead) {
  switch (name) {
    case 'get_university_facts': {
      const u = findUniversity(input.university_name);
      if (!u) return { found: false, note: 'Not in the scraped NIAT partner list.', source: 'niatindia.com/collabs' };
      return {
        found: true, name: u.name, city: u.city, state: u.state, regional_language: u.language,
        degree_awarded_by: u.degree_awarded_by, niat_disclaimer: NIAT_DISCLAIMER,
        source: 'scraped from niatindia.com/collabs on 2026-12-05',
      };
    }
    case 'search_advocate_corpus': {
      const all = await listAdvocates({ language: input.language });
      const scored = all
        .map((a) => {
          let s = 0;
          if (a.objections_had?.includes(input.objection)) s += 0.5;
          if (input.university && a.university === input.university) s += 0.2;
          if (input.district && a.district === input.district) s += 0.15;
          s += Math.min((a.avg_rating || 0) / 5, 1) * 0.1;
          s += Math.min((a.calls_done || 0) / 12, 1) * 0.05;
          return { ...a, match_score: Number(s.toFixed(3)) };
        })
        .filter((a) => a.match_score > 0.1)
        .sort((a, b) => b.match_score - a.match_score)
        .slice(0, 4)
        .map(({ story_raw, whatsapp, ...rest }) => rest);
      return { count: scored.length, advocates: scored };
    }
    case 'create_match': {
      const row = {
        lead_id: input.lead_id, advocate_id: input.advocate_id, objection: input.objection,
        score: input.score, rationale: input.rationale,
        brief_parent: input.brief_parent, brief_advocate: input.brief_advocate, status: 'proposed',
      };
      const rec = await insertMatch(row);
      await patchLead(input.lead_id, {
        primary_objection: input.objection, objection_conf: input.confidence, stage: 'matched',
      });
      return { ok: true, match_id: rec.id, status: rec.status, match: rec };
    }
    case 'flag_for_counsellor': {
      await patchLead(input.lead_id, { primary_objection: input.objection, stage: 'escalated' });
      return { ok: true, escalated: true, reason: input.reason };
    }
    default:
      throw new Error(`Unknown tool ${name}`);
  }
}
