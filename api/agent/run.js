// Streams the matcher agent's trace to the browser over SSE so every tool call
// is visible as it happens. This is the "run the agent" button on the dashboard.
import { getLead } from '../../lib/store.js';
import { runAgent } from '../../lib/agent.js';

export default async function handler(req, res) {
  const leadId = (req.query?.lead_id) || (req.body?.lead_id);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  const send = (ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`);

  try {
    const lead = await getLead(leadId);
    if (!lead) { send({ type: 'fatal', error: `No lead ${leadId}` }); return res.end(); }
    const { result, usage } = await runAgent({ lead, onEvent: send });
    send({ type: 'complete', result, usage });
  } catch (err) {
    send({
      type: 'fatal',
      code: err.code || null,
      error: err.code === 'NO_KEY'
        ? 'ANTHROPIC_API_KEY is not set on this deployment, so the agent cannot run.'
        : String(err.message || err),
    });
  }
  res.end();
}
