# Nammakam · నమ్మకం

**A parent-to-parent proof engine for NIAT.** It matches a hesitant parent to a parent who already paid — same language, same district, same fear, same host university — and brokers the conversation between them.

Built for the NxtWave Jr. Growth Manager Growth Hack Challenge, Layer 3. Track B (bottom-of-funnel).

---

## Why this system and not another one

Two facts from the audit drive everything here:

- **NIAT has never graduated a student.** The first cohort entered in May 2024 on a four-year program, so the first graduate exists in 2028. The placement packages on NIAT's site carry a disclaimer that they come from *"multiple NxtWave programs (including online upskilling cohorts)."*
- **NIAT awards no degree.** 35+ partner universities host the program inside their own B.Tech seats, so the family signs with a university they have usually never heard of — and the answer differs for each of the 33 campuses in this dataset.

A parent is being asked for a multi-lakh, four-year, irreversible decision on evidence that is structurally unavailable until 2028. The only proof that exists today is *another parent who already made the same bet*. NIAT already productised peer proof — for students only, tagged in their own words **"Only Students."** The person signing the cheque has no equivalent.

That gap is the avenue. This system is the machine that fills it.

## The four components

| # | Component | What it does |
|---|---|---|
| 1 | **Harvester** | Enrolled parent sends a WhatsApp voice note in their own language → Gemini transcribes the audio natively → Claude extracts a structured, objection-indexed advocate record |
| 2 | **Matcher agent** | A real tool-calling loop on `claude-opus-5-5`. Classifies the objection from counsellor notes, looks up real university facts, searches the consented advocate corpus, writes both briefs — or escalates |
| 3 | **Broker + handoff** | WhatsApp Cloud API invite to both sides, call outcome recorded, structured "objection resolved / not" written back for the counsellor |
| 4 | **Dashboard** | The live link. Streams the agent's tool calls as they happen, and instruments the Layer 2 experiment: treatment vs control, and the kill switch |

A Vercel cron runs daily and escalates any match invited over 48 hours ago with no completed call.

**Tools connected:** Claude · Gemini · WhatsApp Cloud API · Supabase · Vercel cron · a live scrape of NIAT's partner-university list.

## The agent is an agent, not a chatbot

Four strict tools, `tool_choice: auto`, a real loop — the model decides what to call and in what order:

- `get_university_facts` — reads the scraped NIAT dataset so the agent answers "what even is this university?" from real data rather than recall
- `search_advocate_corpus` — consented advocates only, scored on shared objection, university, district and call history
- `create_match` — writes the match and both briefs, the parent's one in their own language
- `flag_for_counsellor` — escalates when no advocate fits or a peer call cannot help

The system prompt holds the 2028 proof gap as a hard constraint: never imply a NIAT graduate exists, never quote a package, never promise a job.

## Real public data

`lib/universities.scraped.json` — **33 NIAT partner universities** scraped from `niatindia.com/collabs` on 2026-12-05. Names and cities verbatim from NIAT's own site; state and regional language derived.

## Honesty in the build

- Advocate and lead records are **synthetic**, carry `is_synthetic: true`, and the UI badges them. No real NIAT parent, student or lead appears anywhere. The pipeline over them is real.
- When WhatsApp is not configured, the send returns `simulated: true` and the UI labels it as simulated. It is never shown as delivered.
- Without Supabase the app serves the seed corpus from memory so the live link works, and says so.
- Without `ANTHROPIC_API_KEY` the agent is disabled with the reason on screen rather than faking a trace.

## Running it

```bash
npm install
cp .env.example .env     # add at minimum ANTHROPIC_API_KEY
node dev.js              # http://localhost:3300
```

`dev.js` dispatches `/api/*` to the same handler modules Vercel runs, so local behaviour matches the deployment.

### Deploy

Import the repo on Vercel, set the environment variables from `.env.example`, deploy.

For persistence, add Supabase from Vercel's Storage tab — it injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for you — then run `schema.sql` in the Supabase SQL editor. Without it the app runs from an in-memory corpus and says so on screen.

### WhatsApp

A Meta **test number** is enough — no business verification. Point the webhook at `/api/whatsapp` and use `WA_VERIFY_TOKEN` as the verify token. Use a System User token, not the temporary one from the setup page, which expires in 24 hours.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | The matcher agent and story extraction |
| `GEMINI_API_KEY` | for audio | Native voice-note transcription |
| `WA_PHONE_NUMBER_ID`, `WA_ACCESS_TOKEN`, `WA_VERIFY_TOKEN` | for live WhatsApp | Cloud API send and webhook |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | optional | Persistence; in-memory fallback otherwise |
| `CRON_SECRET` | optional | Protects the cron route |

## Challenge deliverables

- [`docs/01-niat-audit.md`](docs/01-niat-audit.md) — Layer 1, the 60-minute audit
- [`docs/02-track-b-avenue.md`](docs/02-track-b-avenue.md) — Layer 2, Track B and the avenue
