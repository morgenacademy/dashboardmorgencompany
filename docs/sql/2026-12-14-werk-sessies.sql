-- Werk & omzet (tab #/werk) — schemawijziging, 14-12-2026.
-- Uitvoeren in Supabase (project jeqvjtnxgxpjviwhjmzr). Idempotent.

-- 1. Herkenning van klanten in de agenda.
--    email_domains: maildomeinen van de klant (pharmapartners.nl). Een deelnemer
--    met dat domein koppelt het agenda-item aan deze klant.
--    aliases: andere namen of afkortingen die in titels voorkomen (PP, MKB Boost).
alter table public.customers
  add column if not exists email_domains text[] not null default '{}',
  add column if not exists aliases text[] not null default '{}';

-- 2. Werk uit de agenda: één rij per agenda-item per uitvoerder.
--    id = Outlook-id, met ':karin' of ':harmen' erachter (zonder achtervoegsel = Team).
--    start_at/end_at zijn lokale wandkloktijd (Europe/Amsterdam), zonder tijdzone.
--    confirmed = door Karin of Harmen bevestigd; de import raakt die rij dan niet meer aan.
--    ignored = geen klantwerk (privé, intern); telt nergens mee.
create table if not exists public.work_sessions (
  id               text primary key,
  person           text not null check (person in ('Karin', 'Harmen', 'Team')),
  start_at         timestamp not null,
  end_at           timestamp not null,
  title            text not null default '',
  location         text,
  attendee_domains text[] not null default '{}',
  kind             text not null default 'overleg'
                   check (kind in ('levering', 'voorbereiding', 'overleg', 'sales', 'reistijd')),
  customer_id      text references public.customers(id) on delete set null,
  project_id       text references public.projects(id) on delete set null,
  matched_by       text check (matched_by in ('eerder', 'titel', 'domein', 'handmatig')),
  confirmed        boolean not null default false,
  ignored          boolean not null default false,
  source           text not null default 'outlook' check (source in ('outlook', 'handmatig')),
  updated_at       timestamptz not null default now(),
  check (end_at > start_at)
);
create index if not exists work_sessions_start_idx on public.work_sessions (start_at);
create index if not exists work_sessions_project_idx on public.work_sessions (project_id);

alter table public.work_sessions enable row level security;
drop policy if exists "anon all work_sessions" on public.work_sessions;
create policy "anon all work_sessions" on public.work_sessions
  for all to anon using (true) with check (true);
grant select, insert, update, delete on public.work_sessions to anon, authenticated;

-- 3. Startwaarden voor de herkenning (14-12-2026, uit Karins agenda sep–dec).
update public.customers set email_domains = '{pharmapartners.nl}', aliases = '{PP,Pharma Partners,PharmAcademy}' where id = 'cus_america_tower';
update public.customers set email_domains = '{agrifoodcapital.nl,mkbteamnob.nl}', aliases = '{MKB Boost,AgriFood}' where id = 'cus_agrifood';
update public.customers set email_domains = '{tilburg.nl}', aliases = '{AI Hub,AI-Hub}' where id = 'cus_gem_tilburg';
update public.customers set email_domains = '{rtl.nl,persgroep.net,adalliance.nl,dpgmedia.nl}', aliases = '{RTL,DPG,DPG Media}' where id = 'cus_mrwja38ry5ps';
update public.customers set email_domains = '{maekacademie.nl}', aliases = '{MAEK}' where id = 'cus_maek';
update public.customers set email_domains = '{asr.nl,asrnederland.nl}', aliases = '{asr}' where id = 'cus_asr';
update public.customers set email_domains = '{vlm.nl}', aliases = '{VLM,Logistiek Prijs}' where id = 'cus_vml';
update public.customers set email_domains = '{cist.nl}' where id = 'cus_cist';
update public.customers set aliases = '{Lindehaeghe}' where id = 'cus_lindenhaeghe_b_v';
update public.customers set aliases = '{Vermeulen}' where id = 'cus_trappenfabriek';
update public.customers set email_domains = '{gemeentebreda.nl,breda.nl}' where id = 'cus_gem_breda';
