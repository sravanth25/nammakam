// One-shot seeding for a freshly created Supabase database. The tables must
// already exist (run schema.sql in the SQL editor first — supabase-js cannot
// issue DDL). Inserts are idempotent: re-running changes nothing.
import { ADVOCATES, LEADS } from '../lib/seed.js';
import { persistent } from '../lib/store.js';

export default async function handler(req, res) {
  if (!persistent) {
    return res.status(400).json({
      ok: false,
      error: 'No Supabase connected. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then redeploy.',
    });
  }
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const db = createClient(
      process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } },
    );

    const advocates = ADVOCATES.map((a) => ({ ...a, is_synthetic: true, consent_ts: new Date().toISOString() }));
    const leads = LEADS.map((l) => ({ ...l, stage: 'stalled', outcome: 'open', is_synthetic: true }));

    const r1 = await db.from('advocates').upsert(advocates, { onConflict: 'id' });
    if (r1.error) throw new Error(`advocates: ${r1.error.message}`);
    const r2 = await db.from('leads').upsert(leads, { onConflict: 'id' });
    if (r2.error) throw new Error(`leads: ${r2.error.message}`);

    const [{ count: ac }, { count: lc }] = await Promise.all([
      db.from('advocates').select('*', { count: 'exact', head: true }),
      db.from('leads').select('*', { count: 'exact', head: true }),
    ]);
    res.status(200).json({ ok: true, advocates: ac, leads: lc, note: 'Seeded. Reload the dashboard.' });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: String(err.message || err),
      hint: 'If this says a relation does not exist, the tables have not been created yet — run schema-split.sql in the Supabase SQL editor.',
    });
  }
}
