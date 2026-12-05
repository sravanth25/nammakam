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

-- ---------------------------------------------------------------
-- Seed data. SYNTHETIC demonstration records only.
-- ---------------------------------------------------------------

insert into advocates (id,parent_name,student_name,language,district,state,university,cohort_year,income_band,objections_had,story_raw,story_summary,consent,consent_ts,calls_done,avg_rating,is_synthetic) values
  ('adv_01','Srinivas R.','Harika','te','Hyderabad','Telangana','SMR University',2024,'8-15L',ARRAY['degree_legitimacy','placement_proof']::text[],'Naaku modata university peru vinaledu. SMR ani cheppinapudu, nenu Google lo vethikanu, emi kanipinchaledu. Naa thammudu Hyderabad lo software lo pani chestadu, athanu campus ki velli choosadu. Appudu nenu nammanu. Ippudu naa kuthuru moodo samvatsaram lo undi, oka startup lo intern chestundi, nela ki 18 vele vastundi. Degree SMR University nunche vastundi, NIAT nunche kaadu — adi nenu modate ardham chesukovali.','Had never heard of the host university and found little online. Sent a software-engineer relative to visit the campus in person before paying. Daughter is now in her third year with a paid internship. Stresses that he had to understand early that the degree comes from the university, not from NIAT.',true,now(),7,4.7,true),
  ('adv_02','Lakshmi Devi K.','Teja','te','Guntur','Andhra Pradesh','Chalapathi University',2024,'4-8L',ARRAY['fee_affordability','vs_traditional_college']::text[],'Memu fee gurinchi chaala bhayapaddamu. Naa bharta ki sontha kirana shop undi, nela aadaayam sthiramga undadu. Memu education loan teesukunnamu, mundu rejected ayindi, taruvata vere bank lo ayindi. Naa aathma nalo oka maata — mamma, nenu normal college lo cherithe nenu kooda normal ga undipothanu. Adi naaku gurthundi. Ippudu vaadu moodo samvatsaram, sontha ga projects chesthunnadu.','Family runs a provision shop with irregular income and was frightened by the fee. First education-loan application was rejected; a second bank approved it. Quotes her son saying he would stay ordinary at an ordinary college. He is in his third year, building his own projects.',true,now(),11,4.9,true),
  ('adv_03','Venkat Rao M.','Divya','te','Visakhapatnam','Andhra Pradesh','Visakha Institute of Engineering & Technology',2025,'15L+',ARRAY['distance_safety','child_capability']::text[],'Naa kuthuru ni hostel lo pettadam naaku ishtam ledu. Ammayi, dooram, nenu raatri nidrapoledu. Memu warden ni kalisamu, hostel choosamu, roommates parents tho matladamu. Oka WhatsApp group chesamu — ippudu andaru parents daily matladutamu. Pace gurinchi — modati rendu nelalu kashtam ayindi, English lo anni. Taruvata adjust ayindi.','Resisted hostel for a daughter and could not sleep over the distance. Met the warden, inspected the hostel and spoke to roommates'' parents, then started a parents WhatsApp group that still talks daily. Says the first two months were hard because everything was in English, after which she adjusted.',true,now(),4,4.5,true),
  ('adv_04','Prasad B.','Rohit','te','Hyderabad','Telangana','Aurora Deemed University',2024,'8-15L',ARRAY['placement_proof','degree_legitimacy']::text[],'Nenu counsellor ni direct ga adiganu — ippati varaku entha mandi NIAT nunchi pass out ayyaru? Aayana cheppaleka poyaru, endukante batch inka pass out kaledu. Adi naaku nachindi, nijam cheppadu. Nenu risk teesukunna, kaani kallu therichi teesukunna. Naa kodukki ippudu internship undi. Pass out 2028 lo, appati varaku proof ledu — idi parents ki clear ga telisi undali.','Asked the counsellor directly how many students had graduated from NIAT and was told none had, because no batch has finished yet. Valued the honesty, and says he took the risk with his eyes open. His son has an internship. States plainly that there is no graduate proof until 2028 and parents should know that going in.',true,now(),9,4.6,true),
  ('adv_05','Sailaja N.','Karthik','te','Vijayawada','Andhra Pradesh','Lingaya''s Institute of Management and Technology',2025,'4-8L',ARRAY['fee_affordability','placement_proof']::text[],'Memu EMI lo kattutunnamu. Prathi nela tension. Kaani naa kodukku ippudu freelance lo konchem sampadistunnadu, adi fee lo kontha help avutundi. Nenu cheppedi okkate — fee plan ni papers meeda clear ga chusukondi, counsellor maata meeda vadhu.','Paying by EMI with monthly anxiety, partly offset by her son''s freelance earnings. Her one piece of advice is to get the fee plan clearly in writing rather than relying on what a counsellor says verbally.',true,now(),6,4.4,true),
  ('adv_06','Ramesh Kumar T.','Sneha','te','Kadapa','Andhra Pradesh','Annamacharya University',2024,'4-8L',ARRAY['vs_traditional_college','child_capability']::text[],'Naa bandhuvulu anta annaru — JEE rank ledu ante normal college ye better ani. Naaku kooda doubt vachindi. Kaani naa kuthuru ki coding meeda interest undi, school lo ne. Memu oka deal pettukunnamu — first year lo chupinchu, ledante maarchukundam. Ippudu aame ni choosi relatives ye adugutunnaru.','Relatives insisted a normal college was better without a JEE rank, and he doubted it too. His daughter had shown interest in coding at school, so they agreed she would prove it in year one or they would change course. Those same relatives now ask him about it.',true,now(),5,4.3,true)
on conflict (id) do nothing;

insert into leads (id,parent_name,student_name,language,district,state,routed_university,nat_date,counselling_date,stage,counsellor_notes,arm,outcome,is_synthetic) values
  ('lead_101','Mohan Reddy','Akhil','te','Hyderabad','Telangana','SMR University','2026-10-18','2026-10-29','stalled','Father attended with student. Positive on curriculum, asked twice ''SMR University ante enti, naaku teliyadu''. Wanted to know if degree is from NxtWave. Said he will discuss with his brother who works in IT. No payment. Two follow-up calls unanswered.','treatment','open',true),
  ('lead_102','Padma Sri','Keerthi','te','Guntur','Andhra Pradesh','Chalapathi University','2026-10-21','2026-11-02','stalled','Mother only, father away. Fee is the blocker — asked about EMI three times and whether loan is possible without property papers. Mentioned a cheaper local college option. Asked for brochure again.','treatment','open',true),
  ('lead_103','Suresh Babu','Vamsi','te','Visakhapatnam','Andhra Pradesh','Visakha Institute of Engineering & Technology','2026-10-11','2026-10-24','stalled','Asked how many NIAT students have been placed so far. Was told batch has not graduated. Went quiet after that. Said ''ఇంకా proof ledu kada'' and ended the call politely. Student very keen.','treatment','open',true),
  ('lead_104','Jyothi Rani','Harsha','te','Vijayawada','Andhra Pradesh','Lingaya''s Institute of Management and Technology','2026-10-25','2026-11-06','stalled','Single mother. Fee plan concern plus wants daughter closer to home. Asked whether hostel is mandatory and if there are girls-only floors. Said she needs time.','treatment','open',true),
  ('lead_105','Narasimha Rao','Pavan','te','Kadapa','Andhra Pradesh','Annamacharya University','2026-10-14','2026-10-27','stalled','Uncle joined the call and pushed back hard — said without JEE rank a regular college is safer and this is a gamble. Parent deferred to uncle. Student disappointed.','treatment','open',true),
  ('lead_106','Anitha K.','Nikhil','te','Hyderabad','Telangana','Aurora Deemed University','2026-10-30','2026-11-11','stalled','Both parents attended. Asked about placement record and about Aurora specifically. Said they would decide after Sankranti. Control arm — counsellor follow-up only.','control','open',true),
  ('lead_107','Ravi Shankar','Deepika','te','Guntur','Andhra Pradesh','Chalapathi University','2026-11-01','2026-11-13','stalled','Fee concern. Asked for scholarship options. Control arm.','control','open',true)
on conflict (id) do nothing;
