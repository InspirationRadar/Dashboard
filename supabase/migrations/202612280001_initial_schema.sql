create extension if not exists pgcrypto;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_normalized text generated always as (lower(regexp_replace(trim(name), '[^a-zA-Z0-9]+', '-', 'g'))) stored unique,
  company_type text not null check (company_type in ('Sázková kancelář','Mateřská skupina','Startup','Technologický dodavatel','Sportovní organizace','Sportovní platforma','Inspirace mimo obor','Médium','Databáze startupů','Konference','UX/UI zdroj','Jiné')),
  description text,
  parent_company_id uuid references public.companies(id) on delete set null,
  country text,
  markets text[] not null default '{}',
  website text,
  logo_url text,
  is_active boolean not null default true,
  monitoring_status text not null default 'pending' check (monitoring_status in ('active','paused','pending','error')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  name text not null,
  url text not null,
  normalized_url text generated always as (lower(regexp_replace(trim(trailing '/' from url), '/+$', ''))) stored unique,
  source_type text not null default 'website',
  priority integer not null default 3 check (priority between 1 and 5),
  frequency text not null default 'weekly' check (frequency in ('daily','weekly','monthly')),
  is_active boolean not null default false,
  acquisition_method text not null default 'rss_autodiscovery' check (acquisition_method in ('rss_autodiscovery','official_api','public_page','manual')),
  permitted boolean not null default false,
  last_status text not null default 'unverified' check (last_status in ('unverified','ok','error','blocked','paused')),
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

create table if not exists public.source_checks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources(id) on delete cascade,
  checked_at timestamptz not null default now(),
  status text not null check (status in ('ok','error','blocked','skipped')),
  http_status integer,
  items_found integer not null default 0,
  error_message text,
  duration_ms integer,
  monitoring_run_id uuid
);

create table if not exists public.innovation_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default '#64748b',
  description text
);

create table if not exists public.innovation_candidates (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  title text not null,
  url text not null,
  normalized_url text generated always as (lower(regexp_replace(trim(trailing '/' from url), '/+$', ''))) stored unique,
  content_hash text,
  content_text text,
  published_at timestamptz,
  discovered_at timestamptz not null default now(),
  language text,
  classification text not null default 'unverified_candidate' check (classification in ('confirmed_launch','announced_future','existing_feature','older_product','unverified_candidate','irrelevant')),
  category text,
  triage_status text not null default 'pending' check (triage_status in ('pending','accepted','rejected','promoted')),
  classification_reason text,
  ai_analysis jsonb,
  created_at timestamptz not null default now(),
  unique(content_hash)
);

create table if not exists public.innovations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  candidate_id uuid unique references public.innovation_candidates(id) on delete set null,
  title text not null,
  summary text not null default '',
  description text not null default '',
  how_it_works text not null default '',
  what_is_original text not null default '',
  problem_solved text not null default '',
  user_benefit text not null default '',
  tipsport_fit text not null default '',
  implementation_effort text,
  responsible_gambling_impact text not null default 'not_assessed' check (responsible_gambling_impact in ('positive','neutral','review_required','negative','not_assessed')),
  score integer not null default 0 check (score between 0 and 100),
  score_type text not null default 'automatic' check (score_type in ('automatic','manual')),
  score_breakdown jsonb not null default '{}'::jsonb,
  verification_status text not null default 'unverified_candidate' check (verification_status in ('confirmed_launch','announced_future','existing_feature','older_product','unverified_candidate','irrelevant')),
  market text,
  published_at timestamptz,
  product_released_at timestamptz,
  discovered_at timestamptz not null default now(),
  source_url text,
  product_image_url text,
  product_video_url text,
  is_interesting boolean not null default false,
  is_relevant boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.innovation_sources (
  innovation_id uuid not null references public.innovations(id) on delete cascade,
  source_id uuid not null references public.sources(id) on delete cascade,
  candidate_id uuid references public.innovation_candidates(id) on delete set null,
  primary key (innovation_id, source_id)
);

create table if not exists public.innovation_category_links (
  innovation_id uuid not null references public.innovations(id) on delete cascade,
  category_id uuid not null references public.innovation_categories(id) on delete cascade,
  primary key (innovation_id, category_id)
);

create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  week_end date not null,
  title text not null,
  executive_summary text not null default '',
  coverage jsonb not null default '{}'::jsonb,
  report_data jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now(),
  unique (week_start, week_end)
);

create table if not exists public.weekly_report_items (
  report_id uuid not null references public.weekly_reports(id) on delete cascade,
  innovation_id uuid not null references public.innovations(id) on delete cascade,
  section text not null,
  rank integer,
  primary key (report_id, innovation_id)
);

create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  innovation_id uuid not null references public.innovations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, innovation_id)
);

create table if not exists public.user_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  innovation_id uuid references public.innovations(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  project_id uuid,
  body text not null check (length(body) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (innovation_id is not null or company_id is not null)
);

create table if not exists public.monitoring_runs (
  id uuid primary key default gen_random_uuid(),
  run_type text not null,
  status text not null default 'running' check (status in ('running','completed','partial','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  sources_checked integer not null default 0,
  candidates_found integer not null default 0,
  errors integer not null default 0,
  details jsonb not null default '{}'::jsonb
);
alter table public.source_checks drop constraint if exists source_checks_monitoring_run_id_fkey;
alter table public.source_checks add constraint source_checks_monitoring_run_id_fkey
  foreign key (monitoring_run_id) references public.monitoring_runs(id) on delete set null;

create table if not exists public.startup_candidates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website text,
  source_url text not null,
  relevance_reason text not null default '',
  market text,
  discovered_at timestamptz not null default now(),
  review_status text not null default 'candidate' check (review_status in ('candidate','accepted','rejected','tracked')),
  company_id uuid references public.companies(id) on delete set null
);
create unique index if not exists startup_candidates_website_unique_idx
  on public.startup_candidates (lower(coalesce(website, source_url)));

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.user_notes drop constraint if exists user_notes_project_id_fkey;
alter table public.user_notes add constraint user_notes_project_id_fkey foreign key (project_id) references public.projects(id) on delete set null;

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists innovations_published_idx on public.innovations (published_at desc);
create index if not exists innovations_score_idx on public.innovations (score desc);
create index if not exists candidates_discovered_idx on public.innovation_candidates (discovered_at desc);
create index if not exists sources_active_frequency_idx on public.sources (is_active, frequency);
create index if not exists source_checks_source_checked_idx on public.source_checks (source_id, checked_at desc);
create index if not exists notes_user_created_idx on public.user_notes (user_id, created_at desc);
create index if not exists companies_type_active_idx on public.companies (company_type, is_active);

alter table public.companies enable row level security;
alter table public.sources enable row level security;
alter table public.source_checks enable row level security;
alter table public.innovation_categories enable row level security;
alter table public.innovation_candidates enable row level security;
alter table public.innovations enable row level security;
alter table public.innovation_sources enable row level security;
alter table public.innovation_category_links enable row level security;
alter table public.weekly_reports enable row level security;
alter table public.weekly_report_items enable row level security;
alter table public.favorites enable row level security;
alter table public.user_notes enable row level security;
alter table public.monitoring_runs enable row level security;
alter table public.startup_candidates enable row level security;
alter table public.projects enable row level security;
alter table public.settings enable row level security;

create policy "Public can read active companies" on public.companies for select using (is_active);
create policy "Public can read active categories" on public.innovation_categories for select using (true);
create policy "Public can read published innovations" on public.innovations for select using (is_relevant);
create policy "Public can read sources linked to innovations" on public.innovation_sources for select using (exists (select 1 from public.innovations i where i.id = innovation_id and i.is_relevant));
create policy "Public can read categories linked to innovations" on public.innovation_category_links for select using (exists (select 1 from public.innovations i where i.id = innovation_id and i.is_relevant));
create policy "Public can read weekly reports" on public.weekly_reports for select using (true);
create policy "Public can read report items" on public.weekly_report_items for select using (true);
create policy "Public can read source metadata" on public.sources for select using (true);
create policy "Public can read source check status" on public.source_checks for select using (true);
create policy "Public can read monitoring run status" on public.monitoring_runs for select using (true);
create policy "Public can read innovation candidates" on public.innovation_candidates for select using (triage_status in ('accepted','promoted'));
create policy "Public can read startup candidates" on public.startup_candidates for select using (review_status in ('candidate','accepted','tracked'));
create policy "Public can read settings" on public.settings for select using (key in ('score_weights','brand'));

create policy "Users manage own favorites" on public.favorites for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Authorized analysts read notes" on public.user_notes for select to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst','admin') and user_id = auth.uid());
create policy "Authorized analysts write notes" on public.user_notes for insert to authenticated
  with check (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst','admin') and user_id = auth.uid());
create policy "Authorized analysts update notes" on public.user_notes for update to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst','admin') and user_id = auth.uid())
  with check (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst','admin') and user_id = auth.uid());
create policy "Authorized analysts delete notes" on public.user_notes for delete to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst','admin') and user_id = auth.uid());
create policy "Users manage own projects" on public.projects for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

insert into public.innovation_categories (name, color, description) values
 ('Soutěže','#e64837','Soutěžní formáty a turnaje'),('Tipovací hry','#e77e42','Free-to-play predikční hry a pick’em'),
 ('Vícekolové soutěže','#c75944','Soutěže s více koly'),('Survivor a eliminace','#8a4db3','Eliminační a survivor mechaniky'),
 ('Komunita','#6d4ae8','Komunitní a sociální interakce'),('Sociální funkce','#7151ca','Sociální funkce a skupiny'),
 ('Personalizace','#c27a17','Personalizace a doporučování'),('Bonusy','#dd624c','Bezpečné odměňovací mechaniky'),
 ('Věrnostní programy','#d08a27','Věrnost a zákaznické programy'),('Výzvy','#008ca2','Mise, výzvy a cíle'),
 ('Gamifikace','#258c68','Herní prvky mimo hru samotnou'),('Sběratelské prvky','#d94f84','Odznaky a sbírky'),
 ('Fantasy sporty','#2474cc','Fantasy ligy a soutěže'),('Predikční hry','#4c76b7','Predikční hry bez nutnosti sázky'),
 ('Fanouškovské aplikace','#358caa','Fan engagement a aplikace'),('Inovativní UX/UI','#75839a','Produktové rozhraní a UX'),
 ('Zodpovědné hraní','#536174','Bezpečí, prevence a kontrola')
on conflict (name) do nothing;

insert into public.companies (name, company_type, country, website, markets) values
('Superbet','Sázková kancelář','Rumunsko','https://superbet.ro/','{"Rumunsko","Polsko","Brazílie"}'),
('Betano','Sázková kancelář','Řecko','https://www.betano.com/','{"Řecko","Portugalsko","Brazílie","Německo"}'),
('Sisal','Sázková kancelář','Itálie','https://www.sisal.com/','{"Itálie","Maroko","Turecko"}'),
('Sportsbet','Sázková kancelář','Austrálie','https://www.sportsbet.com.au/','{"Austrálie"}'),
('DraftKings','Sázková kancelář','USA','https://www.draftkings.com/','{"USA","Kanada"}'),
('STS','Sázková kancelář','Polsko','https://www.sts.pl/','{"Polsko"}'),
('SBK','Sázková kancelář','UK','https://www.sbk.com/','{"UK"}'),
('Sky Bet','Sázková kancelář','UK','https://www.skybet.com/','{"UK"}'),
('Sky Sports','Sportovní platforma','UK','https://www.skysports.com/','{"UK"}'),
('FanDuel','Sázková kancelář','USA','https://www.fanduel.com/','{"USA","Kanada"}'),
('Fanatics','Sázková kancelář','USA','https://sportsbook.fanatics.com/','{"USA"}'),
('BetMGM','Sázková kancelář','USA','https://sports.betmgm.com/','{"USA","UK"}'),
('Caesars Sportsbook','Sázková kancelář','USA','https://www.caesars.com/sportsbook-and-casino','{"USA"}'),
('bet365','Sázková kancelář','UK','https://www.bet365.com/','{"UK","Globální"}'),
('Paddy Power','Sázková kancelář','Irsko','https://www.paddypower.com/','{"Irsko","UK"}'),
('William Hill','Sázková kancelář','UK','https://www.williamhill.com/','{"UK"}'),
('Ladbrokes','Sázková kancelář','UK','https://sports.ladbrokes.com/','{"UK"}'),
('Betfair','Sázková kancelář','UK','https://www.betfair.com/','{"UK","Globální"}'),
('Unibet','Sázková kancelář','Malta','https://www.unibet.com/','{"Francie","Švédsko","Globální"}'),
('Betclic','Sázková kancelář','Francie','https://www.betclic.com/','{"Francie","Polsko","Portugalsko"}'),
('Winamax','Sázková kancelář','Francie','https://www.winamax.fr/','{"Francie","Německo"}'),
('PMU','Sázková kancelář','Francie','https://www.pmu.fr/','{"Francie"}'),
('Lottomatica','Sázková kancelář','Itálie','https://www.lottomatica.it/','{"Itálie"}'),
('Snai','Sázková kancelář','Itálie','https://www.snai.it/','{"Itálie"}'),
('Codere','Sázková kancelář','Španělsko','https://www.codere.com/','{"Španělsko","Mexiko"}'),
('Betsson','Sázková kancelář','Švédsko','https://www.betsson.com/','{"Švédsko","Globální"}'),
('TAB Australia','Sázková kancelář','Austrálie','https://www.tab.com.au/','{"Austrálie"}'),
('Ladbrokes Australia','Sázková kancelář','Austrálie','https://www.ladbrokes.com.au/','{"Austrálie"}'),
('Novibet','Sázková kancelář','Řecko','https://www.novibet.com/','{"Řecko","Brazílie"}'),
('Fortuna','Sázková kancelář','Česko','https://www.ifortuna.cz/','{"Česko","Polsko","Slovensko"}'),
('Sazkabet','Sázková kancelář','Česko','https://www.sazka.cz/','{"Česko"}'),
('Flutter Entertainment','Mateřská skupina','Irsko','https://www.flutter.com/','{"Globální"}'),
('Entain','Mateřská skupina','UK','https://www.entaingroup.com/','{"Globální"}'),
('Kaizen Gaming','Mateřská skupina','Řecko','https://kaizengaming.com/','{"Globální"}'),
('Super Group','Mateřská skupina','Jersey','https://www.sghc.com/','{"Globální"}'),
('FDJ UNITED','Mateřská skupina','Francie','https://www.fdjunited.com/','{"Globální"}'),
('evoke','Mateřská skupina','UK','https://www.evokeplc.com/','{"UK"}'),
('Betsson Group','Mateřská skupina','Švédsko','https://www.betssongroup.com/','{"Globální"}'),
('Wager Games','Startup','USA','https://wagergames.com/','{"USA"}'),
('OpinionKings','Startup','USA','https://opinionkings.com/','{"USA"}'),
('Pixl.Bet','Startup','UK','https://pixl.bet/','{"UK"}'),
('GoldTickets','Startup','USA','https://goldtickets.com/','{"USA"}'),
('Real App','Startup','USA','https://realapp.com/','{"USA"}'),
('Tally','Startup','USA','https://www.tally.bet/','{"USA"}'),
('Rivory','Startup','Globální','https://rivory.io/','{"Globální"}'),
('Topper','Startup','USA','https://topper.gg/','{"USA"}'),
('nxtmove','Startup','Globální','https://nxtmove.io/','{"Globální"}'),
('Losers League','Startup','USA','https://losersleague.com/','{"USA"}'),
('WagerLab','Startup','USA','https://wagerlab.app/','{"USA"}'),
('Juice Reel','Startup','USA','https://juicereel.com/','{"USA"}'),
('Betstamp','Startup','Kanada','https://betstamp.app/','{"Kanada","USA"}'),
('Tipstop','Startup','Globální','https://tipstop.com/','{"Globální"}'),
('Tipstrr','Startup','UK','https://www.tipstrr.com/','{"UK"}'),
('OLBG','Startup','UK','https://www.olbg.com/','{"UK"}'),
('Superbru','Startup','Jižní Afrika','https://www.superbru.com/','{"Globální"}'),
('Sleeper','Startup','USA','https://sleeper.com/','{"USA"}'),
('Underdog Fantasy','Startup','USA','https://underdogfantasy.com/','{"USA"}'),
('PrizePicks','Startup','USA','https://www.prizepicks.com/','{"USA"}'),
('Dabble','Startup','Austrálie','https://dabble.com/','{"Austrálie"}'),
('Sorare','Startup','Francie','https://sorare.com/','{"Globální"}'),
('Kalshi','Startup','USA','https://kalshi.com/','{"USA"}'),
('Polymarket','Startup','Globální','https://polymarket.com/','{"Globální"}'),
('Splash Sports','Startup','USA','https://splashsports.com/','{"USA"}'),
('Betsy','Startup','USA','https://betsy.com/','{"USA"}'),
('Betsie','Startup','USA','https://betsie.com/','{"USA"}'),
('Pikkit','Startup','USA','https://pikkit.com/','{"USA"}'),
('FanHub','Startup','Australia','https://fanhubmedia.com/','{"Austrálie"}'),
('LOW6','Technologický dodavatel','UK','https://low6.com/','{"Globální"}'),
('Smartico','Technologický dodavatel','Bulharsko','https://www.smartico.ai/','{"Globální"}'),
('Monterosa','Technologický dodavatel','UK','https://www.monterosa.co.uk/','{"Globální"}'),
('LiveLike','Technologický dodavatel','USA','https://livelike.com/','{"Globální"}'),
('Genius Sports','Technologický dodavatel','UK','https://www.geniussports.com/','{"Globální"}'),
('Sportradar','Technologický dodavatel','Švýcarsko','https://sportradar.com/','{"Globální"}'),
('Xtremepush','Technologický dodavatel','Irsko','https://www.xtremepush.com/','{"Globální"}'),
('Fast Track','Technologický dodavatel','Malta','https://www.fasttrack-solutions.com/','{"Globální"}'),
('Optimove','Technologický dodavatel','Izrael','https://www.optimove.com/','{"Globální"}'),
('Fans United','Technologický dodavatel','Bulharsko','https://fansunited.com/','{"Globální"}'),
('Gameweek','Technologický dodavatel','Globální','https://gameweek.com/','{"Globální"}'),
('Blocksport','Technologický dodavatel','Švýcarsko','https://blocksport.io/','{"Globální"}'),
('SportCaller','Technologický dodavatel','Irsko','https://sportcaller.com/','{"Globální"}'),
('Fastory','Technologický dodavatel','Francie','https://www.fastory.io/','{"Globální"}'),
('Captain Up','Technologický dodavatel','Izrael','https://captainup.com/','{"Globální"}'),
('Bragg Gaming','Technologický dodavatel','Kanada','https://bragg.group/','{"Globální"}'),
('Playtech','Technologický dodavatel','Isle of Man','https://www.playtech.com/','{"Globální"}'),
('BetConstruct','Technologický dodavatel','Arménie','https://www.betconstruct.com/','{"Globální"}'),
('GR8 Tech','Technologický dodavatel','Kypr','https://gr8.tech/','{"Globální"}'),
('Altenar','Technologický dodavatel','Malta','https://altenar.com/','{"Globální"}'),
('The Watchers','Technologický dodavatel','Globální','https://thewatchers.io/','{"Globální"}'),
('Kambi','Technologický dodavatel','Malta','https://www.kambi.com/','{"Globální"}'),
('EveryMatrix','Technologický dodavatel','Malta','https://everymatrix.com/','{"Globální"}'),
('Amelco','Technologický dodavatel','UK','https://amelco.co.uk/','{"Globální"}'),
('Antavo','Technologický dodavatel','UK','https://antavo.com/','{"Globální"}'),
('Talon.One','Technologický dodavatel','Německo','https://www.talon.one/','{"Globální"}'),
('Open Loyalty','Technologický dodavatel','Polsko','https://openloyalty.io/','{"Globální"}'),
('Eagle Eye','Technologický dodavatel','UK','https://eagleeye.com/','{"Globální"}'),
('Fantasy Premier League','Sportovní platforma','UK','https://fantasy.premierleague.com/','{"Globální"}'),
('FPL Challenge','Sportovní platforma','UK','https://fantasy.premierleague.com/','{"Globální"}'),
('UEFA Gaming','Sportovní platforma','Švýcarsko','https://gaming.uefa.com/','{"Globální"}'),
('FIFA','Sportovní organizace','Švýcarsko','https://www.fifa.com/','{"Globální"}'),
('NBA','Sportovní organizace','USA','https://www.nba.com/','{"Globální"}'),
('NFL','Sportovní organizace','USA','https://www.nfl.com/','{"Globální"}'),
('Formula 1 Fantasy','Sportovní platforma','UK','https://fantasy.formula1.com/','{"Globální"}'),
('MotoGP Fantasy','Sportovní platforma','Španělsko','https://fantasy.motogp.com/','{"Globální"}'),
('ESPN','Sportovní platforma','USA','https://www.espn.com/','{"Globální"}'),
('CBS Sports','Sportovní platforma','USA','https://www.cbssports.com/','{"USA"}'),
('Yahoo Fantasy','Sportovní platforma','USA','https://sports.yahoo.com/fantasy/','{"USA"}'),
('DAZN','Sportovní platforma','UK','https://www.dazn.com/','{"Globální"}'),
('Sofascore','Sportovní platforma','Chorvatsko','https://www.sofascore.com/','{"Globální"}'),
('FotMob','Sportovní platforma','Norsko','https://www.fotmob.com/','{"Globální"}'),
('Flashscore','Sportovní platforma','Česko','https://www.flashscore.com/','{"Globální"}'),
('OneFootball','Sportovní platforma','Německo','https://onefootball.com/','{"Globální"}'),
('The Athletic','Sportovní platforma','USA','https://www.nytimes.com/athletic/','{"Globální"}'),
('Strava','Inspirace mimo obor','USA','https://www.strava.com/','{"Globální"}'),
('Nike Run Club','Inspirace mimo obor','USA','https://www.nike.com/nrc-app','{"Globální"}'),
('Adidas Running','Inspirace mimo obor','Německo','https://www.adidas.com/','{"Globální"}'),
('Garmin Connect','Inspirace mimo obor','USA','https://connect.garmin.com/','{"Globální"}'),
('Zwift','Inspirace mimo obor','USA','https://www.zwift.com/','{"Globální"}'),
('Fitbit','Inspirace mimo obor','USA','https://www.fitbit.com/','{"Globální"}'),
('Duolingo','Inspirace mimo obor','USA','https://www.duolingo.com/','{"Globální"}'),
('Chess.com','Inspirace mimo obor','USA','https://www.chess.com/','{"Globální"}'),
('Brilliant','Inspirace mimo obor','USA','https://brilliant.org/','{"Globální"}'),
('Kahoot!','Inspirace mimo obor','Norsko','https://kahoot.com/','{"Globální"}'),
('Quizizz / Wayground','Inspirace mimo obor','USA','https://wayground.com/','{"Globální"}'),
('Reddit','Inspirace mimo obor','USA','https://www.reddit.com/','{"Globální"}'),
('Discord','Inspirace mimo obor','USA','https://discord.com/','{"Globální"}'),
('Twitch','Inspirace mimo obor','USA','https://www.twitch.tv/','{"Globální"}'),
('Instagram','Inspirace mimo obor','USA','https://www.instagram.com/','{"Globální"}'),
('TikTok','Inspirace mimo obor','USA','https://www.tiktok.com/','{"Globální"}'),
('Spotify','Inspirace mimo obor','Švédsko','https://newsroom.spotify.com/','{"Globální"}'),
('Netflix','Inspirace mimo obor','USA','https://about.netflix.com/','{"Globální"}'),
('YouTube','Inspirace mimo obor','USA','https://blog.youtube/','{"Globální"}'),
('Starbucks','Inspirace mimo obor','USA','https://www.starbucks.com/rewards/','{"Globální"}'),
('Lidl Plus','Inspirace mimo obor','Německo','https://www.lidl.com/','{"Evropa"}'),
('McDonald''s','Inspirace mimo obor','USA','https://www.mcdonalds.com/','{"Globální"}'),
('LEGO Insiders','Inspirace mimo obor','Dánsko','https://www.lego.com/insiders','{"Globální"}'),
('Sephora','Inspirace mimo obor','Francie','https://www.sephora.com/','{"Globální"}'),
('Revolut','Inspirace mimo obor','UK','https://www.revolut.com/','{"Globální"}'),
('eToro','Inspirace mimo obor','Izrael','https://www.etoro.com/','{"Globální"}'),
('TradingView','Inspirace mimo obor','USA','https://www.tradingview.com/','{"Globální"}'),
('Clash Royale','Inspirace mimo obor','Finsko','https://supercell.com/en/games/clashroyale/','{"Globální"}'),
('Brawl Stars','Inspirace mimo obor','Finsko','https://supercell.com/en/games/brawlstars/','{"Globální"}'),
('Monopoly GO!','Inspirace mimo obor','USA','https://www.monopolygo.com/','{"Globální"}'),
('Pokémon GO','Inspirace mimo obor','USA','https://pokemongolive.com/','{"Globální"}')
on conflict (name_normalized) do nothing;

update public.companies child set parent_company_id = parent.id
from (values
 ('Paddy Power','Flutter Entertainment'),('FanDuel','Flutter Entertainment'),('Betfair','Flutter Entertainment'),('Sportsbet','Flutter Entertainment'),
 ('Sky Bet','Flutter Entertainment'),('William Hill','evoke'),('Ladbrokes','Entain'),('BetMGM','Entain'),('Betano','Kaizen Gaming'),
 ('Superbet','Super Group'),('Sisal','FDJ UNITED'),('Betsson','Betsson Group')
) as relationships(child_name,parent_name)
join public.companies parent on parent.name = relationships.parent_name
where child.name = relationships.child_name;

insert into public.sources (name,url,source_type,frequency,priority,acquisition_method) values
('BettingStartups','https://www.bettingstartups.com/','industry_media','daily',1,'rss_autodiscovery'),
('SBC News','https://sbcnews.co.uk/','industry_media','daily',1,'rss_autodiscovery'),
('SBC Americas','https://sbcamericas.com/','industry_media','daily',1,'rss_autodiscovery'),
('SBC Noticias','https://sbcnoticias.com/','industry_media','daily',2,'rss_autodiscovery'),
('iGaming Business','https://igamingbusiness.com/','industry_media','daily',1,'rss_autodiscovery'),
('NEXT.io','https://next.io/','industry_media','daily',1,'rss_autodiscovery'),
('Gaming Intelligence','https://www.gamingintelligence.com/','industry_media','daily',2,'rss_autodiscovery'),
('EGR Global','https://www.egr.global/','industry_media','daily',2,'rss_autodiscovery'),
('Gambling Insider','https://www.gamblinginsider.com/','industry_media','daily',2,'rss_autodiscovery'),
('SiGMA News','https://sigma.world/news/','industry_media','daily',2,'rss_autodiscovery'),
('Yogonet','https://www.yogonet.com/international/','industry_media','daily',2,'rss_autodiscovery'),
('Insider Sport','https://insidersport.com/','industry_media','daily',2,'rss_autodiscovery'),
('SportsPro','https://www.sportspro.com/','sports_media','daily',1,'rss_autodiscovery'),
('Front Office Sports','https://frontofficesports.com/','sports_media','daily',2,'rss_autodiscovery'),
('Sports Business Journal','https://www.sportsbusinessjournal.com/','sports_media','daily',2,'rss_autodiscovery'),
('SportsTechX','https://www.sportstechx.com/','sports_media','weekly',2,'rss_autodiscovery'),
('SportsTechX Weekly','https://newsletter.sportstechx.com/','newsletter','weekly',3,'public_page'),
('Product Hunt','https://www.producthunt.com/','startup_database','weekly',2,'rss_autodiscovery'),
('Crunchbase','https://www.crunchbase.com/','startup_database','weekly',3,'public_page'),
('Dealroom','https://dealroom.co/','startup_database','weekly',3,'public_page'),
('Y Combinator','https://www.ycombinator.com/companies','startup_database','weekly',2,'rss_autodiscovery'),
('SportsTechX Atlas','https://www.atlas.sportstechx.com/','startup_database','weekly',2,'public_page'),
('SportsStartups','https://sportsstartups.com/','startup_database','weekly',2,'rss_autodiscovery'),
('STWS Directory','https://stws.co/directory/','startup_database','weekly',3,'public_page'),
('iGaming Business Directory','https://igamingbusiness.com/directory/','startup_database','weekly',3,'public_page'),
('BetaList','https://betalist.com/','startup_database','weekly',3,'rss_autodiscovery'),
('F6S','https://www.f6s.com/','startup_database','weekly',3,'public_page'),
('Wellfound','https://wellfound.com/','startup_database','weekly',3,'public_page'),
('SBC Summit','https://sbcevents.com/sbc-summit/','conference','monthly',2,'rss_autodiscovery'),
('SBC First Pitch','https://sbcevents.com/','conference','monthly',2,'public_page'),
('SBC Product Innovation Showcase','https://sbcevents.com/','conference','monthly',2,'public_page'),
('ICE Barcelona','https://www.icegaming.com/','conference','monthly',2,'rss_autodiscovery'),
('SiGMA','https://sigma.world/','conference','monthly',3,'public_page'),
('SiGMA Startup Pitch','https://sigma.world/','conference','monthly',3,'public_page'),
('iGB L!VE','https://www.igblive.com/','conference','monthly',2,'rss_autodiscovery'),
('Pitch iGB','https://www.igblive.com/','conference','monthly',3,'public_page'),
('SportsPro AI + Tech','https://www.sportspromedia.com/','conference','monthly',3,'rss_autodiscovery'),
('Mobbin','https://mobbin.com/','ux_source','weekly',3,'public_page'),
('Page Flows','https://pageflows.com/','ux_source','weekly',3,'public_page'),
('Growth.Design','https://growth.design/','ux_source','weekly',3,'rss_autodiscovery'),
('GoodUI','https://goodui.org/','ux_source','weekly',3,'public_page'),
('AppBrain','https://www.appbrain.com/','ux_source','weekly',3,'public_page'),
('Really Good Emails','https://reallygoodemails.com/','ux_source','weekly',3,'public_page'),
('App Store','https://www.apple.com/app-store/','ux_source','weekly',3,'public_page'),
('Google Play','https://play.google.com/store','ux_source','weekly',3,'public_page'),
('Sensor Tower','https://sensortower.com/','ux_source','weekly',3,'public_page'),
('LinkedIn','https://www.linkedin.com/','ux_source','weekly',3,'public_page'),
('YouTube','https://www.youtube.com/','ux_source','weekly',3,'public_page'),
('Reddit','https://www.reddit.com/','ux_source','weekly',3,'public_page'),
('Pitch ICE','https://www.icegaming.com/','conference','monthly',3,'public_page'),
('HYPE Sports Innovation','https://www.hypesportsinnovation.com/','conference','monthly',3,'public_page'),
('Comcast SportsTech','https://www.comcastsportstech.com/','conference','monthly',3,'public_page'),
('Stadia Ventures','https://www.stadiaventures.com/','conference','monthly',3,'public_page'),
('leAD Sports & Health Tech','https://leadsports.org/','conference','monthly',3,'public_page'),
('Global Sports Innovation Center','https://www.gsic.eu/','conference','monthly',3,'public_page')
on conflict (normalized_url) do nothing;

insert into public.sources (company_id,name,url,source_type,frequency,priority,acquisition_method)
select c.id, c.name || ' · oficiální web', c.website, 'company_product',
       case when c.company_type = 'Sázková kancelář' then 'daily' else 'weekly' end,
       2, 'rss_autodiscovery'
from public.companies c
where c.website is not null
on conflict (normalized_url) do nothing;

insert into public.settings (key,value,description) values
('score_weights','{"tipsport_relevance":30,"originality":25,"user_benefit":20,"project_fit":15,"technical_feasibility":10}'::jsonb,'Výchozí váhy automatického skóre 0–100; dopad zodpovědného hraní se hodnotí samostatně.'),
('brand','{"name":"Market Radar","shortName":"MR","organization":"Tipsport · Product intelligence","accent":"#e44131"}'::jsonb,'Centrální identita aplikace.')
on conflict (key) do nothing;
