create table if not exists public.innovation_sources (
  id text primary key,
  name text not null,
  url text not null,
  mode text not null check (mode in ('rss', 'manual')),
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.innovation_sources (id, name, url, mode, enabled)
values
  ('betsson-group', 'Betsson Group', 'https://betssongroup.com/feed/', 'manual', false),
  ('igaming-business', 'iGaming Business', 'https://igamingbusiness.com/feed/', 'rss', true),
  ('sbc-news', 'SBC News', 'https://sbcnews.co.uk/feed/', 'rss', true),
  ('genius-sports', 'Genius Sports', 'https://www.geniussports.com/newsroom/', 'manual', false),
  ('entain', 'Entain', 'https://www.entaingroup.com/news-insights/latest-news/', 'manual', false)
on conflict (id) do update
set name = excluded.name,
    url = excluded.url,
    mode = excluded.mode,
    enabled = excluded.enabled;

create table if not exists public.innovations (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.innovation_sources(id),
  source_name text not null,
  external_id text not null,
  canonical_url text not null unique,
  title text not null,
  summary text not null default '',
  organization_names text[] not null default '{}',
  organization_evidence text[] not null default '{}',
  image_urls text[] not null default '{}',
  published_at timestamptz,
  source_categories text[] not null default '{}',
  category text not null default 'unassigned'
    check (category in ('betting', 'contests', 'community', 'bonuses', 'unassigned')),
  category_evidence text[] not null default '{}',
  region text not null default 'unassigned'
    check (region in ('europe', 'north_america', 'latin_america', 'asia_pacific', 'africa', 'global', 'unassigned')),
  region_evidence text[] not null default '{}',
  relevance_status text not null default 'unassigned'
    check (relevance_status in ('high', 'medium', 'unassigned', 'rejected')),
  relevance_score smallint
    check (relevance_score between 0 and 100 or relevance_score is null),
  relevance_reason text not null default 'Relevance dosud nebyla vyhodnocena.',
  relevance_evidence text[] not null default '{}',
  verification_status text not null default 'candidate'
    check (verification_status = 'candidate'),
  ingested_at timestamptz not null default now()
);

alter table public.innovations
  add column if not exists organization_names text[] not null default '{}',
  add column if not exists organization_evidence text[] not null default '{}',
  add column if not exists image_urls text[] not null default '{}',
  add column if not exists relevance_status text not null default 'unassigned',
  add column if not exists relevance_score smallint,
  add column if not exists relevance_reason text not null default 'Relevance dosud nebyla vyhodnocena.',
  add column if not exists relevance_evidence text[] not null default '{}';

alter table public.innovations
  drop constraint if exists innovations_relevance_status_check,
  add constraint innovations_relevance_status_check
    check (relevance_status in ('high', 'medium', 'unassigned', 'rejected')),
  drop constraint if exists innovations_relevance_score_check,
  add constraint innovations_relevance_score_check
    check (relevance_score between 0 and 100 or relevance_score is null);

create index if not exists innovations_published_at_idx
  on public.innovations (published_at desc nulls last);
create index if not exists innovations_category_region_idx
  on public.innovations (category, region);
create index if not exists innovations_relevance_idx
  on public.innovations (relevance_status, relevance_score desc);

create table if not exists public.user_innovation_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  innovation_id uuid not null references public.innovations(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, innovation_id)
);

create table if not exists public.monitor_status (
  id boolean primary key default true check (id),
  last_attempted_at timestamptz,
  last_success_at timestamptz,
  last_run_ok boolean not null default false,
  successful_source_count integer not null default 0,
  failed_source_count integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.monitor_status (id)
values (true)
on conflict (id) do nothing;

alter table public.innovation_sources enable row level security;
alter table public.innovations enable row level security;
alter table public.user_innovation_state enable row level security;
alter table public.monitor_status enable row level security;

drop policy if exists "Public can read source registry" on public.innovation_sources;
create policy "Public can read source registry"
  on public.innovation_sources for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can read candidate innovations" on public.innovations;
create policy "Public can read candidate innovations"
  on public.innovations for select
  to anon, authenticated
  using (true);

drop policy if exists "Users can read their own processing state" on public.user_innovation_state;
create policy "Users can read their own processing state"
  on public.user_innovation_state for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their own processing state" on public.user_innovation_state;
create policy "Users can add their own processing state"
  on public.user_innovation_state for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own processing state" on public.user_innovation_state;
create policy "Users can update their own processing state"
  on public.user_innovation_state for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own processing state" on public.user_innovation_state;
create policy "Users can delete their own processing state"
  on public.user_innovation_state for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Public can read monitor status" on public.monitor_status;
create policy "Public can read monitor status"
  on public.monitor_status for select
  to anon, authenticated
  using (true);

grant select on public.innovation_sources, public.innovations, public.monitor_status to anon, authenticated;
grant select, insert, update, delete on public.user_innovation_state to authenticated;
grant select, insert, update on public.innovation_sources, public.innovations, public.monitor_status to service_role;
