-- Nammakam: parent-to-parent proof engine for NIAT
-- Supabase / Postgres schema

create table if not exists advocates (
  id              text primary key,
  parent_name     text not null,
  student_name    text,
  language        text not null,          -- te | hi | ta | kn | ml | en
  district        text not null,
  state           text,
  university      text not null,          -- host university their child attends
  cohort_year     int,
  income_band     text,                   -- proxy: self-reported band
  objections_had  text[] not null default '{}',
  story_raw       text,                   -- transcript of their WhatsApp voice note
  story_summary   text,
  consent         boolean not null default false,
  consent_ts      timestamptz,
  calls_done      int not null default 0,
  avg_rating      numeric,
  whatsapp        text,
  is_synthetic     boolean not null default true,
  created_at      timestamptz not null default now()
);

create table if not exists leads (
  id                text primary key,
  parent_name       text not null,
  student_name      text,
  language          text not null,
  district          text not null,
  state             text,
  routed_university text,                 -- university counselling steered them to
  nat_date          date,
  counselling_date  date,
  stage             text not null default 'stalled',
  counsellor_notes  text,
  primary_objection text,                 -- set by the agent
  objection_conf    numeric,
  arm               text not null default 'treatment',  -- treatment | control
  outcome           text not null default 'open',       -- open | confirmed | lost
  is_synthetic      boolean not null default true,
  created_at        timestamptz not null default now()
);

create table if not exists matches (
  id            bigserial primary key,
  lead_id       text not null references leads(id),
  advocate_id   text not null references advocates(id),
  objection     text not null,
  score         numeric,
  rationale     text,
  brief_parent  text,                     -- in the parent's language
  brief_advocate text,
  status        text not null default 'proposed', -- proposed | invited | accepted | declined | completed
  invited_at    timestamptz,
  completed_at  timestamptz,
  resolved      boolean,
  created_at    timestamptz not null default now()
);

create table if not exists agent_runs (
  id          bigserial primary key,
  lead_id     text,
  trace       jsonb not null default '[]',
  tokens_in   int,
  tokens_out  int,
  ms          int,
  created_at  timestamptz not null default now()
);

create table if not exists wa_events (
  id         bigserial primary key,
  direction  text not null,              -- in | out
  wa_from    text,
  wa_to      text,
  kind       text,                       -- text | audio
  body       text,
  media_id   text,
  raw        jsonb,
  created_at timestamptz not null default now()
);

create index if not exists leads_stage_idx on leads(stage, arm);
create index if not exists adv_match_idx on advocates(language, district, university);
