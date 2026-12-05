// Store with two backends. If Supabase env vars are present it persists there;
// otherwise it serves the seed corpus from memory so the live demo link always
// works. Writes in memory-mode do not survive across serverless invocations —
// the UI says so rather than pretending otherwise.
import { ADVOCATES, LEADS } from './seed.js';

// Accept the names Vercel's Supabase integration injects as well as the plain
// ones, so the app works whether the database was wired up through Vercel or by
// pasting keys in by hand.
const url =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.POSTGRES_URL_NON_POOLING?.match(/https?:\/\/[^\s]+/)?.[0];
const key =
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY;
export const persistent = Boolean(url && key);

let sb = null;
async function client() {
  if (!persistent) return null;
  if (!sb) {
    const { createClient } = await import('@supabase/supabase-js');
    sb = createClient(url, key, { auth: { persistSession: false } });
  }
  return sb;
}

const mem = {
  advocates: ADVOCATES.map((a) => ({ ...a, is_synthetic: true })),
  leads: LEADS.map((l) => ({ ...l, stage: 'stalled', outcome: 'open', is_synthetic: true })),
  matches: [],
  agent_runs: [],
  wa_events: [],
};

export async function listAdvocates(filter = {}) {
  const db = await client();
  if (db) {
    let q = db.from('advocates').select('*').eq('consent', true);
    if (filter.language) q = q.eq('language', filter.language);
    const { data, error } = await q;
    if (error) throw new Error(`advocates: ${error.message}`);
    return data || [];
  }
  return mem.advocates.filter((a) => a.consent && (!filter.language || a.language === filter.language));
}

export async function listLeads() {
  const db = await client();
  if (db) {
    const { data, error } = await db.from('leads').select('*').order('counselling_date', { ascending: true });
    if (error) throw new Error(`leads: ${error.message}`);
    return data || [];
  }
  return mem.leads;
}

export async function getLead(id) {
  return (await listLeads()).find((l) => l.id === id) || null;
}

export async function listMatches() {
  const db = await client();
  if (db) {
    const { data, error } = await db.from('matches').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(`matches: ${error.message}`);
    return data || [];
  }
  return mem.matches;
}

export async function insertMatch(row) {
  const db = await client();
  if (db) {
    const { data, error } = await db.from('matches').insert(row).select().single();
    if (error) throw new Error(`insertMatch: ${error.message}`);
    return data;
  }
  const rec = { id: mem.matches.length + 1, created_at: new Date().toISOString(), status: 'proposed', ...row };
  mem.matches.unshift(rec);
  return rec;
}

export async function updateMatch(id, patch) {
  const db = await client();
  if (db) {
    const { data, error } = await db.from('matches').update(patch).eq('id', id).select().single();
    if (error) throw new Error(`updateMatch: ${error.message}`);
    return data;
  }
  const rec = mem.matches.find((m) => String(m.id) === String(id));
  if (rec) Object.assign(rec, patch);
  return rec || null;
}

export async function patchLead(id, patch) {
  const db = await client();
  if (db) {
    const { error } = await db.from('leads').update(patch).eq('id', id);
    if (error) throw new Error(`patchLead: ${error.message}`);
    return;
  }
  const rec = mem.leads.find((l) => l.id === id);
  if (rec) Object.assign(rec, patch);
}

export async function insertAdvocate(row) {
  const db = await client();
  if (db) {
    const { data, error } = await db.from('advocates').upsert(row).select().single();
    if (error) throw new Error(`insertAdvocate: ${error.message}`);
    return data;
  }
  const rec = { ...row, calls_done: 0, is_synthetic: true };
  const i = mem.advocates.findIndex((a) => a.id === row.id);
  if (i >= 0) mem.advocates[i] = { ...mem.advocates[i], ...rec }; else mem.advocates.push(rec);
  return rec;
}

export async function logRun(row) {
  const db = await client();
  if (db) { await db.from('agent_runs').insert(row); return; }
  mem.agent_runs.unshift({ id: mem.agent_runs.length + 1, created_at: new Date().toISOString(), ...row });
}

export async function logWa(row) {
  const db = await client();
  if (db) { await db.from('wa_events').insert(row); return; }
  mem.wa_events.unshift({ id: mem.wa_events.length + 1, created_at: new Date().toISOString(), ...row });
  if (mem.wa_events.length > 200) mem.wa_events.pop();
}

export async function listWa(limit = 40) {
  const db = await client();
  if (db) {
    const { data } = await db.from('wa_events').select('*').order('created_at', { ascending: false }).limit(limit);
    return data || [];
  }
  return mem.wa_events.slice(0, limit);
}
