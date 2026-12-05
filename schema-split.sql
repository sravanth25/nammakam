-- ===== STATEMENT 1 of 7 — run this alone =====
create table if not exists advocates (
  id              text primary key,
  parent_name     text not null,
  student_name    text,
  language        text not null,
  district        text not null,
  state           text,
  university      text not null,
  cohort_year     int,
  income_band     text,
  objections_had  text[] not null default '{}',
  story_raw       text,
  story_summary   text,
  consent         boolean not null default false,
  consent_ts      timestamptz,
  calls_done      int not null default 0,
  avg_rating      numeric,
  whatsapp        text,
  is_synthetic     boolean not null default true,
  created_at      timestamptz not null default now()
);

-- ===== STATEMENT 2 of 7 — run this alone =====
create table if not exists leads (
  id                text primary key,
  parent_name       text not null,
  student_name      text,
  language          text not null,
  district          text not null,
  state             text,
  routed_university text,
  nat_date          date,
  counselling_date  date,
  stage             text not null default 'stalled',
  counsellor_notes  text,
  primary_objection text,
  objection_conf    numeric,
  arm               text not null default 'treatment',
  outcome           text not null default 'open',
  is_synthetic      boolean not null default true,
  created_at        timestamptz not null default now()
);

-- ===== STATEMENT 3 of 7 — run this alone =====
create table if not exists matches (
  id            bigserial primary key,
  lead_id       text not null references leads(id),
  advocate_id   text not null references advocates(id),
  objection     text not null,
  score         numeric,
  rationale     text,
  brief_parent  text,
  brief_advocate text,
  status        text not null default 'proposed',
  invited_at    timestamptz,
  completed_at  timestamptz,
  resolved      boolean,
  created_at    timestamptz not null default now()
);

-- ===== STATEMENT 4 of 7 — run this alone =====
create table if not exists agent_runs (
  id          bigserial primary key,
  lead_id     text,
  trace       jsonb not null default '[]',
  tokens_in   int,
  tokens_out  int,
  ms          int,
  created_at  timestamptz not null default now()
);

-- ===== STATEMENT 5 of 7 — run this alone =====
create table if not exists wa_events (
  id         bigserial primary key,
  direction  text not null,
  wa_from    text,
  wa_to      text,
  kind       text,
  body       text,
  media_id   text,
  raw        jsonb,
  created_at timestamptz not null default now()
);

-- ===== STATEMENT 6 of 7 — run this alone =====
create index if not exists leads_stage_idx on leads(stage, arm);

-- ===== STATEMENT 7 of 7 — run this alone =====
create index if not exists adv_match_idx on advocates(language, district, university);
