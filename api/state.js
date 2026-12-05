import { listLeads, listMatches, listAdvocates, listWa, persistent } from '../lib/store.js';
import { universities } from '../lib/universities.js';
import { OBJECTIONS } from '../lib/objections.js';

export default async function handler(req, res) {
  try {
    const [leads, matches, advocates, wa] = await Promise.all([
      listLeads(), listMatches(), listAdvocates(), listWa(25),
    ]);
    const treatment = leads.filter((l) => l.arm === 'treatment');
    const control = leads.filter((l) => l.arm === 'control');
    const invited = matches.filter((m) => ['invited', 'accepted', 'completed'].includes(m.status));
    const completed = matches.filter((m) => m.status === 'completed');
    const rate = (n, d) => (d ? Number((n / d).toFixed(3)) : null);

    res.status(200).json({
      config: {
        persistent,
        agent_key_present: Boolean(process.env.ANTHROPIC_API_KEY),
        whatsapp_configured: Boolean(process.env.WA_PHONE_NUMBER_ID && process.env.WA_ACCESS_TOKEN),
        transcription_configured: Boolean(process.env.GEMINI_API_KEY),
      },
      objections: OBJECTIONS,
      universities_count: universities.length,
      universities,
      leads, matches, advocates, wa,
      metrics: {
        leads_total: leads.length,
        treatment_n: treatment.length,
        control_n: control.length,
        matched: matches.length,
        invited: invited.length,
        completed: completed.length,
        // Layer 2 kill switch: below 0.35 acceptance the channel does not exist.
        call_acceptance: rate(completed.length, invited.length),
        acceptance_threshold: 0.35,
        confirm_treatment: rate(treatment.filter((l) => l.outcome === 'confirmed').length, treatment.length),
        confirm_control: rate(control.filter((l) => l.outcome === 'confirmed').length, control.length),
      },
    });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
}
