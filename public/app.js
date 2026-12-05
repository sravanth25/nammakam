const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(0)}%`);
let STATE = null;
const SENT = {};   // invite receipts, kept across dashboard refreshes
// Serverless functions do not share memory, so without Supabase a match written
// by the agent is not visible to the next request. Keep what this browser saw so
// the brief always renders; persistence is what enables the broker actions.
const LOCAL = [];

$('#theme').onclick = () => {
  const dark = document.documentElement.dataset.theme !== 'light';
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
  $('#theme').textContent = dark ? 'Dark mode' : 'Light mode';
};

async function load() {
  const r = await fetch('/api/state');
  STATE = await r.json();
  if (STATE.error) { $('#tiles').innerHTML = `<p class="err">${esc(STATE.error)}</p>`; return; }
  renderBadges(); renderTiles(); renderLeads(); renderMatches();
  renderMeter(); renderFunnel(); renderUnis(); renderWa();
}

function renderBadges() {
  const c = STATE.config;
  const b = [
    ['Synthetic data', 'warn', '◆'],
    [c.agent_key_present ? 'Agent key set' : 'No ANTHROPIC_API_KEY', c.agent_key_present ? 'on' : 'off', c.agent_key_present ? '✓' : '✕'],
    [c.whatsapp_configured ? 'WhatsApp live' : 'WhatsApp simulated', c.whatsapp_configured ? 'on' : 'warn', c.whatsapp_configured ? '✓' : '◆'],
    [c.transcription_configured ? 'Transcription ready' : 'No GEMINI_API_KEY', c.transcription_configured ? 'on' : 'off', c.transcription_configured ? '✓' : '✕'],
    [c.persistent ? 'Supabase connected' : 'In-memory store', c.persistent ? 'on' : 'warn', c.persistent ? '✓' : '◆'],
  ];
  $('#badges').innerHTML = b.map(([t, k, i]) => `<span class="badge ${k}">${i} ${esc(t)}</span>`).join('');
}

function renderTiles() {
  const m = STATE.metrics;
  const tiles = [
    ['Stalled leads', m.leads_total, `${m.treatment_n} treatment · ${m.control_n} control`],
    ['Matched by agent', m.matched, 'advocate paired to objection'],
    ['Calls completed', m.completed, `of ${m.invited} invited`],
    ['Advocate corpus', STATE.advocates.length, 'consented enrolled parents'],
    ['Partner universities', STATE.universities_count, 'scraped from niatindia.com'],
  ];
  $('#tiles').innerHTML = tiles.map(([k, v, n]) =>
    `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="n">${esc(n)}</div></div>`).join('');
}

function renderLeads() {
  const stalled = STATE.leads.filter((l) => l.arm === 'treatment');
  $('#lead').innerHTML = stalled.map((l) =>
    `<option value="${esc(l.id)}">${esc(l.parent_name)} · ${esc(l.district)} · ${esc(l.routed_university)}${l.primary_objection ? ' · ' + esc(l.primary_objection) : ''}</option>`).join('');
  showNotes();
  $('#lead').onchange = showNotes;
  $('#runnote').textContent = STATE.config.agent_key_present ? '' : 'Agent cannot run without ANTHROPIC_API_KEY.';
  $('#run').disabled = !STATE.config.agent_key_present;
}

function showNotes() {
  const l = STATE.leads.find((x) => x.id === $('#lead').value);
  if (!l) return;
  $('#leadnotes').className = 'brief';
  $('#leadnotes').innerHTML =
    `<div class="who">Counsellor notes · ${esc(l.parent_name)} · counselled ${esc(l.counselling_date)}</div>${esc(l.counsellor_notes)}`;
}

$('#run').onclick = () => {
  const leadId = $('#lead').value;
  const trace = $('#trace');
  trace.className = 'trace'; trace.innerHTML = ''; $('#matchout').innerHTML = '';
  $('#run').disabled = true; $('#runnote').textContent = 'running…';

  const es = new EventSource(`/api/agent/run?lead_id=${encodeURIComponent(leadId)}`);
  es.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (ev.type === 'complete') {
      es.close(); $('#run').disabled = false; $('#runnote').textContent = '';
      if (ev.result?.match) LOCAL.unshift(ev.result.match);
      renderMatchResult(ev.result); load();
      return;
    }
    trace.insertAdjacentHTML('beforeend', eventHtml(ev));
    trace.scrollTop = trace.scrollHeight;
    if (ev.type === 'fatal') { es.close(); $('#run').disabled = false; $('#runnote').textContent = ''; }
  };
  es.onerror = () => { es.close(); $('#run').disabled = false; $('#runnote').textContent = 'stream closed'; };
};

function eventHtml(ev) {
  const tag = `<span class="tag">${esc(ev.type)}</span>`;
  if (ev.type === 'tool_call') return `<div class="ev tool_call">${tag}${esc(ev.name)}<pre>${esc(JSON.stringify(ev.input, null, 1))}</pre></div>`;
  if (ev.type === 'tool_result') {
    const o = JSON.stringify(ev.output);
    return `<div class="ev tool_result">${tag}${esc(ev.name)}<pre>${esc(o.length > 700 ? o.slice(0, 700) + ' …' : o)}</pre></div>`;
  }
  if (ev.type === 'tool_error' || ev.type === 'fatal') return `<div class="ev ${ev.type}">${tag}${esc(ev.error)}</div>`;
  if (ev.type === 'text') return `<div class="ev text">${tag}<pre>${esc(ev.text)}</pre></div>`;
  if (ev.type === 'usage') return `<div class="ev">${tag}${ev.tokens_in} in · ${ev.tokens_out} out · ${ev.ms} ms</div>`;
  if (ev.type === 'start') return `<div class="ev">${tag}${esc(ev.lead_id)} · ${esc(ev.model)}</div>`;
  return `<div class="ev">${tag}${esc(ev.reason || '')}</div>`;
}

function renderMatchResult(result) {
  if (!result) return;
  if (result.escalated) {
    $('#matchout').innerHTML = `<div class="card"><h3>Escalated to a counsellor</h3><p class="note">${esc(result.reason)}</p></div>`;
    return;
  }
  $('#matchout').innerHTML = `<div class="card"><h3>Match recorded · id ${esc(result.match_id)}</h3><p class="note">See the broker section below for the briefs and to send the invite.</p></div>`;
}

function renderMatches() {
  const el = $('#matches');
  const seen = new Set(STATE.matches.map((m) => String(m.id)));
  const all = [...STATE.matches, ...LOCAL.filter((m) => !seen.has(String(m.id)))];
  if (!all.length) { el.innerHTML = '<p class="note">No matches yet — run the agent above.</p>'; return; }
  const ephemeral = !STATE.config.persistent;
  el.innerHTML = (ephemeral ? '<p class="note synthetic">◆ No Supabase connected, so matches live only in this browser tab and the invite is disabled. Add SUPABASE_URL and SUPABASE_SERVICE_KEY to persist them and enable the broker.</p>' : '') + all.map((m) => {
    const a = STATE.advocates.find((x) => x.id === m.advocate_id);
    const l = STATE.leads.find((x) => x.id === m.lead_id);
    const obj = STATE.objections[m.objection];
    return `<div class="card">
      <h3>${esc(l?.parent_name || m.lead_id)} → ${esc(a?.parent_name || m.advocate_id)}
        <span class="badge">${esc(m.status)}</span></h3>
      <p class="note"><b>${esc(obj?.label || m.objection)}</b>${m.score ? ` · match ${Number(m.score).toFixed(2)}` : ''}
        ${a ? ` · ${esc(a.district)} · child in year ${2027 - (a.cohort_year || 2024)} at ${esc(a.university)}` : ''}</p>
      ${m.rationale ? `<p class="note">${esc(m.rationale)}</p>` : ''}
      ${m.brief_parent ? `<div class="brief"><div class="who">To the hesitant parent — in their language</div>${esc(m.brief_parent)}</div>` : ''}
      ${m.brief_advocate ? `<div class="brief"><div class="who">To the advocate parent</div>${esc(m.brief_advocate)}</div>` : ''}
      <div class="row" style="margin-top:10px">
        <button data-act="invite" data-id="${esc(m.id)}" ${m.status !== 'proposed' || ephemeral ? 'disabled' : ''}>Send WhatsApp invite</button>
        <button data-act="resolved" data-id="${esc(m.id)}" ${m.status !== 'invited' || ephemeral ? 'disabled' : ''}>Call done · objection resolved</button>
        <button data-act="open" data-id="${esc(m.id)}" ${m.status !== 'invited' || ephemeral ? 'disabled' : ''}>Call done · still hesitant</button>
      </div>
      <div class="note" id="mnote-${esc(m.id)}">${SENT[m.id] || ''}</div>
    </div>`;
  }).join('');

  el.querySelectorAll('button[data-act]').forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.id, act = b.dataset.act;
      b.disabled = true;
      const payload = act === 'invite'
        ? { match_id: id, action: 'invite' }
        : { match_id: id, action: 'complete', resolved: act === 'resolved' };
      const r = await fetch('/api/match', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const j = await r.json();
      const note = $(`#mnote-${id}`);
      if (j.error) { note.innerHTML = `<span class="err">${esc(j.error)}</span>`; b.disabled = false; return; }
      if (j.sent) {
        SENT[id] = j.sent.map((s) => `<div>→ ${esc(s.label)}: ${s.simulated ? `<span class="synthetic">simulated (${esc(s.reason)})</span>` : s.ok ? `sent, id ${esc(s.wa_message_id)}` : `<span class="err">${esc(s.error)}</span>`}</div>`).join('');
        note.innerHTML = SENT[id];
      }
      setTimeout(load, 600);
    };
  });
}

function renderMeter() {
  const m = STATE.metrics, t = m.acceptance_threshold, v = m.call_acceptance;
  const has = v !== null && v !== undefined;
  const ok = has && v >= t;
  const col = !has ? 'var(--text-secondary)' : ok ? 'var(--good)' : 'var(--critical)';
  $('#meter').innerHTML = `
    <div class="row" style="justify-content:space-between">
      <div><b style="font-size:14px">Kill switch · call acceptance</b>
        <div class="note">Share of invited parents who accept and complete the call. Below the threshold the channel does not exist, whatever conversion does.</div></div>
      <div class="status ${!has ? 'idle' : ok ? 'good' : 'bad'}">${!has ? '○ no data yet' : ok ? '✓ above threshold' : '✕ below threshold'}</div>
    </div>
    <div class="mtrack" style="margin-top:12px">
      <div class="mfill" style="width:${has ? Math.min(v * 100, 100) : 0}%;background:${col}"></div>
      <div class="mthresh" style="left:${t * 100}%"></div>
    </div>
    <div class="mlab"><span>${has ? pct(v) + ' accepted' : 'awaiting first invites'}</span><span>threshold ${pct(t)}</span><span>100%</span></div>
    <div class="tiles" style="margin-top:16px">
      <div class="tile"><div class="k"><i class="swatch" style="background:var(--series-1)"></i>Seat confirmation · treatment</div><div class="v">${pct(m.confirm_treatment)}</div><div class="n">n = ${m.treatment_n}</div></div>
      <div class="tile"><div class="k"><i class="swatch" style="background:var(--series-2)"></i>Seat confirmation · control</div><div class="v">${pct(m.confirm_control)}</div><div class="n">n = ${m.control_n} · counsellor follow-up only</div></div>
      <div class="tile"><div class="k">Threshold to proceed</div><div class="v">1.6×</div><div class="n">and ≥4pp absolute over control</div></div>
    </div>`;
}

const STAGES = [
  ['Counselled, stalled', (l) => true, 'var(--ord-1)'],
  ['Objection classified', (l) => Boolean(l.primary_objection), 'var(--ord-2)'],
  ['Matched to advocate', (l) => ['matched', 'objection_resolved', 'objection_open'].includes(l.stage), 'var(--ord-3)'],
  ['Call completed', (l) => ['objection_resolved', 'objection_open'].includes(l.stage), 'var(--ord-4)'],
  ['Seat confirmed', (l) => l.outcome === 'confirmed', 'var(--ord-5)'],
];

function funnelRows() {
  const t = STATE.leads.filter((l) => l.arm === 'treatment');
  return STAGES.map(([label, fn, col]) => ({ label, col, n: t.filter(fn).length, total: t.length }));
}

function renderFunnel() {
  const rows = funnelRows();
  const max = Math.max(...rows.map((r) => r.n), 1);
  $('#funnellegend').innerHTML = `<span><i style="background:var(--ord-3)"></i>Treatment arm, stage by stage — one hue, light to dark with the funnel</span>`;
  $('#funnel').innerHTML = rows.map((r) => `
    <div class="frow">
      <span>${esc(r.label)}</span>
      <div class="ftrack"><div class="fbar" style="width:${(r.n / max) * 100}%;background:${r.col}"></div></div>
      <span class="fval">${r.n}</span>
    </div>`).join('');
  $('#funneltable').innerHTML = `<table><thead><tr><th>Stage</th><th>Leads</th><th>Share of arm</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.n}</td><td class="num">${r.total ? ((r.n / r.total) * 100).toFixed(0) + '%' : '—'}</td></tr>`).join('')}
  </tbody></table>`;
}

$('#tabletoggle').onclick = () => {
  const t = $('#funneltable'), hidden = t.classList.contains('hide');
  t.classList.toggle('hide');
  $('#tabletoggle').textContent = hidden ? 'Hide table' : 'Show data as table';
};

function renderUnis() {
  $('#unicount').textContent = STATE.universities_count;
  const used = new Set(STATE.leads.map((l) => l.routed_university));
  $('#unis').innerHTML = `<table><thead><tr><th>University (degree awarded by)</th><th>City</th><th>State</th><th>Regional language</th></tr></thead><tbody>
    ${STATE.universities.map((u) => `<tr><td>${esc(u.name)}${used.has(u.name) ? ' <span class="badge">in this cohort</span>' : ''}</td><td>${esc(u.city || '—')}</td><td>${esc(u.state || '—')}</td><td>${esc(u.language)}</td></tr>`).join('')}
  </tbody></table>`;
}

function renderWa() {
  if (!STATE.wa.length) { $('#walog').innerHTML = '<p class="note">No messages yet.</p>'; return; }
  $('#walog').innerHTML = `<table><thead><tr><th>Dir</th><th>Party</th><th>Kind</th><th>Body</th></tr></thead><tbody>
    ${STATE.wa.map((w) => `<tr><td>${w.direction === 'in' ? '← in' : '→ out'}</td><td>${esc(w.wa_from || w.wa_to || '—')}</td><td>${esc(w.kind || '')}</td><td>${esc((w.body || '').slice(0, 160))}</td></tr>`).join('')}
  </tbody></table>`;
}

const SAMPLE = `Naa peru Ramana, nenu Khammam nunchi. Naa kodukku Chaitanya lo cheradu. Memu modata chaala bhayapaddamu, fee entha ekkuva ani. Naa bharya cheppindi normal college ye better ani. Kaani nenu campus ki velli choosanu, projects choosanu, appudu decide chesanu. Education loan teesukunnamu. Ippudu vaadu second year, oka company lo intern chestunnadu nela ki padi vele vastundi. Vere parents naaku phone chesthe nenu matladutanu, naa number ivvandi, parledu.`;
$('#sample').onclick = () => { $('#transcript').value = SAMPLE; };

$('#harvest').onclick = async () => {
  const transcript = $('#transcript').value.trim();
  if (!transcript) return;
  $('#harvest').disabled = true; $('#harvestnote').textContent = 'extracting…';
  try {
    const r = await fetch('/api/harvest', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transcript }),
    });
    const j = await r.json();
    if (j.error) { $('#harvestout').innerHTML = `<p class="err">${esc(j.error)}</p>`; }
    else {
      const f = j.fields;
      $('#harvestout').innerHTML = `<div class="card"><h3>Advocate record extracted</h3>
        <p class="note">${esc(f.parent_name)} · ${esc(f.district)} · ${esc(f.university)} · language ${esc(f.language)} · consent ${f.consent ? 'yes' : 'no'}</p>
        <p class="note">Objections they had: ${f.objections_had.map((o) => `<span class="badge">${esc(o)}</span>`).join(' ')}</p>
        <div class="brief"><div class="who">Structured summary</div>${esc(f.story_summary)}</div></div>`;
      load();
    }
  } catch (e) { $('#harvestout').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  $('#harvest').disabled = false; $('#harvestnote').textContent = '';
};

load();
