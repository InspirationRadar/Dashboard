begin;

create extension if not exists pgcrypto;

create table if not exists public.market_radar_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  first_name text not null default '',
  last_name text not null default '',
  role text not null default 'user' check (role in ('user','analyst','admin')),
  account_status text not null default 'pending' check (account_status in ('pending','active','rejected','blocked')),
  identity_verified_at timestamptz,
  registered_at timestamptz not null default now(),
  last_sign_in_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.market_radar_admin_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.market_radar_verification_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count between 0 and 5),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.innovation_images (
  id uuid primary key default gen_random_uuid(),
  innovation_id uuid references public.innovations(id) on delete cascade,
  candidate_id uuid references public.innovation_candidates(id) on delete cascade,
  url text not null,
  source_url text,
  attribution text,
  license text,
  usage_confirmed boolean not null default false,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  constraint approved_image_evidence check (approval_status <> 'approved' or (
    usage_confirmed and approved_at is not null and
    url ~* '^https?://[^/[:space:]]+' and source_url is not null
    and source_url ~* '^https?://[^/[:space:]]+' and nullif(trim(license),'') is not null)),
  constraint innovation_image_owner check (innovation_id is not null or candidate_id is not null)
);

create index if not exists innovation_images_innovation_idx on public.innovation_images (innovation_id);
create index if not exists innovation_images_candidate_idx on public.innovation_images (candidate_id);
create index if not exists profiles_status_idx on public.market_radar_profiles (account_status);

insert into public.market_radar_profiles (user_id,email,first_name,last_name,role,account_status,registered_at,last_sign_in_at)
select u.id,
       coalesce(u.email,''),
       coalesce(u.raw_user_meta_data->>'first_name',''),
       coalesce(u.raw_user_meta_data->>'last_name',''),
       'user',
       'pending',
       coalesce(u.created_at,now()),
       u.last_sign_in_at
from auth.users u
on conflict (user_id) do nothing;

-- Authorization is based on current database state, never on a stale JWT role.
create or replace function public.market_radar_current_role()
returns text language sql stable security definer set search_path=''
as $$
  select coalesce((select p.role from public.market_radar_profiles p
    where p.user_id=auth.uid() and p.account_status='active'
      and p.identity_verified_at is not null
      and p.email ~* '^[^@[:space:]]+@tipsport[.]cz$'), 'none');
$$;

create or replace function public.market_radar_is_approved()
returns boolean language sql stable security definer set search_path=''
as $$ select public.market_radar_current_role() in ('user','analyst','admin'); $$;

create or replace function public.enforce_tipsport_registration()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='UPDATE' then
    -- Without email verification, address changes must not be possible.
    if new.email is distinct from old.email then
      raise exception 'Změnu e-mailu musí vyřešit správce novou ověřenou registrací.';
    end if;
    return new;
  end if;
  if new.email is null or new.email !~* '^[^@[:space:]]+@tipsport[.]cz$' then
    raise exception 'Registrace je povolena pouze pro e-mailovou doménu @tipsport.cz.';
  end if;
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data,'{}'::jsonb)
    || jsonb_build_object('role','user','account_status','pending');
  return new;
end;
$$;
drop trigger if exists enforce_tipsport_registration on auth.users;
create trigger enforce_tipsport_registration
before insert or update of email on auth.users
for each row execute function public.enforce_tipsport_registration();

create or replace function public.create_market_radar_profile()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='UPDATE' then
    update public.market_radar_profiles set last_sign_in_at=new.last_sign_in_at
      where user_id=new.id;
    return new;
  end if;
  insert into public.market_radar_profiles (
    user_id,email,first_name,last_name,role,account_status,registered_at,last_sign_in_at
  ) values (
    new.id,coalesce(new.email,''),
    coalesce(new.raw_user_meta_data->>'first_name',''),
    coalesce(new.raw_user_meta_data->>'last_name',''),
    'user','pending',coalesce(new.created_at,now()),new.last_sign_in_at
  ) on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists create_market_radar_profile on auth.users;
create trigger create_market_radar_profile
after insert or update of last_sign_in_at on auth.users
for each row execute function public.create_market_radar_profile();

-- Serializes administrator role/status changes, including concurrent attempts
-- to remove the last administrator. Verification state cannot be client-written.
create or replace function public.admin_set_user_account(
  target_user_id uuid, new_status text default null, new_role text default null
)
returns void language plpgsql security definer set search_path=''
as $$
declare
  target public.market_radar_profiles%rowtype;
  next_status text;
  next_role text;
begin
  perform pg_advisory_xact_lock(681273019);
  if public.market_radar_current_role() <> 'admin' then
    raise exception 'Administrátorská oprávnění jsou vyžadována.';
  end if;
  select p.* into target from public.market_radar_profiles p where p.user_id=target_user_id for update;
  if not found then raise exception 'Uživatel nebyl nalezen.'; end if;
  next_status := coalesce(new_status,target.account_status);
  next_role := coalesce(new_role,target.role);
  if next_status not in ('pending','active','rejected','blocked') or next_role not in ('user','analyst','admin') then
    raise exception 'Neplatný stav nebo role.';
  end if;
  if next_status='active' and (target.identity_verified_at is null or target.account_status not in ('active','blocked')
      or target.email !~* '^[^@[:space:]]+@tipsport[.]cz$') then
    raise exception 'Neověřený účet musí být schválen jednorázovým kódem.';
  end if;
  if new_role is not null and next_role<>target.role and (target.account_status<>'active' or next_status<>'active') then
    raise exception 'Roli lze měnit pouze u aktivního účtu.';
  end if;
  if target.role='admin' and target.account_status='active' and target.identity_verified_at is not null
     and (next_status<>'active' or next_role<>'admin')
     and not exists(select 1 from public.market_radar_profiles p where p.user_id<>target_user_id
       and p.role='admin' and p.account_status='active' and p.identity_verified_at is not null
       and p.email ~* '^[^@[:space:]]+@tipsport[.]cz$') then
    raise exception 'Posledního aktivního administrátora nelze zablokovat ani mu odebrat roli.';
  end if;
  update public.market_radar_profiles set account_status=next_status,
    role=case when next_status in ('pending','rejected') then 'user' else next_role end,
    identity_verified_at=case when next_status in ('pending','rejected') then null else target.identity_verified_at end,
    updated_at=now() where user_id=target_user_id;
  if next_status<>'pending' or target.account_status<>'pending' then
    update public.market_radar_verification_codes set used_at=now()
      where user_id=target_user_id and used_at is null;
  end if;
  insert into public.market_radar_admin_actions(actor_id,target_user_id,action,details)
    values (auth.uid(),target_user_id,'account_update',jsonb_build_object('status',next_status,'role',next_role));
end;
$$;

-- A signed-in, pending user generates their OWN challenge. The admin receives
-- it through an independently verified corporate channel. Only the hash is stored.
-- PostgreSQL 15 built-ins gen_random_uuid/sha256 avoid pgcrypto search_path issues.
create or replace function public.request_market_radar_verification_code()
returns text language plpgsql security definer set search_path=''
as $$
declare
  caller uuid := auth.uid();
  code text;
begin
  perform 1 from public.market_radar_profiles where user_id=caller
    and account_status='pending' and email ~* '^[^@[:space:]]+@tipsport[.]cz$' for update;
  if not found then raise exception 'Kód je dostupný jen čekajícímu účtu.'; end if;
  if exists(select 1 from public.market_radar_verification_codes where user_id=caller
     and created_at > now()-interval '1 minute') then
    raise exception 'Nový kód lze vytvořit nejdříve za jednu minutu.';
  end if;
  code := upper(replace(gen_random_uuid()::text,'-',''));
  update public.market_radar_verification_codes set used_at=now()
    where user_id=caller and used_at is null;
  insert into public.market_radar_verification_codes(user_id,code_hash,expires_at,created_by)
    values (caller,encode(sha256(convert_to(code,'UTF8')),'hex'),now()+interval '15 minutes',caller);
  return code;
end;
$$;

-- Atomic verification AND activation. Returning false on an invalid code commits
-- the failed-attempt counter (an exception would roll it back).
create or replace function public.admin_approve_market_radar_account(
  target_user_id uuid, supplied_code text, identity_confirmed boolean
)
returns boolean language plpgsql security definer set search_path=''
as $$
declare
  challenge public.market_radar_verification_codes%rowtype;
begin
  perform pg_advisory_xact_lock(681273019);
  if public.market_radar_current_role()<>'admin' then
    raise exception 'Administrátorská oprávnění jsou vyžadována.';
  end if;
  if identity_confirmed is distinct from true then
    raise exception 'Potvrďte nezávislé ověření identity.';
  end if;
  perform 1 from public.market_radar_profiles where user_id=target_user_id and account_status='pending'
    and email ~* '^[^@[:space:]]+@tipsport[.]cz$' for update;
  if not found then raise exception 'Účet není ve stavu čekající registrace.'; end if;
  select c.* into challenge from public.market_radar_verification_codes c
    where c.user_id=target_user_id and c.used_at is null and c.expires_at>now() and c.attempt_count<5
    order by c.created_at desc limit 1 for update;
  if not found then return false; end if;
  if supplied_code is null or upper(trim(supplied_code)) !~ '^[A-F0-9]{32}$'
      or challenge.code_hash<>encode(sha256(convert_to(upper(trim(supplied_code)),'UTF8')),'hex') then
    update public.market_radar_verification_codes set attempt_count=attempt_count+1,
      used_at=case when attempt_count+1>=5 then now() else null end where id=challenge.id;
    return false;
  end if;
  update public.market_radar_verification_codes set used_at=now() where id=challenge.id;
  update public.market_radar_profiles set account_status='active',role='user',
    identity_verified_at=now(),updated_at=now() where user_id=target_user_id;
  insert into public.market_radar_admin_actions(actor_id,target_user_id,action,details)
    values(auth.uid(),target_user_id,'identity_verified_and_approved',jsonb_build_object('verified',true));
  return true;
end;
$$;

alter table public.market_radar_profiles enable row level security;
alter table public.market_radar_admin_actions enable row level security;
alter table public.market_radar_verification_codes enable row level security;
alter table public.innovation_images enable row level security;

drop policy if exists "Users read own profile" on public.market_radar_profiles;
create policy "Users read own profile" on public.market_radar_profiles for select to authenticated
  using (user_id=auth.uid() or public.market_radar_current_role()='admin');
drop policy if exists "Users update own profile names" on public.market_radar_profiles;

drop policy if exists "Admin read audit" on public.market_radar_admin_actions;
create policy "Admin read audit" on public.market_radar_admin_actions for select to authenticated
  using (public.market_radar_current_role()='admin');

-- Verification secrets and writes are available only via the restricted RPCs.
drop policy if exists "Admin read verification codes" on public.market_radar_verification_codes;
drop policy if exists "Approved read innovation images" on public.innovation_images;
create policy "Approved read innovation images" on public.innovation_images for select to authenticated
  using (approval_status='approved' and usage_confirmed and public.market_radar_is_approved()
    and exists(select 1 from public.innovations i where i.id=innovation_id and i.is_relevant));
drop policy if exists "Analysts manage candidate images" on public.innovation_images;

-- Explicit grants for projects with auto-exposure disabled.
revoke all on public.market_radar_profiles,public.market_radar_admin_actions,
  public.market_radar_verification_codes,public.innovation_images from public,anon,authenticated;
grant select on public.market_radar_profiles,public.market_radar_admin_actions,public.innovation_images to authenticated;

drop policy if exists "Public can read innovation candidates" on public.innovation_candidates;
drop policy if exists "Authorized analysts read innovation candidates" on public.innovation_candidates;
drop policy if exists "Authorized analysts update innovation candidates" on public.innovation_candidates;
create policy "Analysts read innovation candidates" on public.innovation_candidates for select to authenticated
  using (public.market_radar_current_role() in ('analyst','admin'));
create policy "Analysts update innovation candidates" on public.innovation_candidates for update to authenticated
  using (public.market_radar_current_role() in ('analyst','admin') and triage_status <> 'promoted')
  with check (public.market_radar_current_role() in ('analyst','admin') and triage_status <> 'promoted');

drop policy if exists "Public can read published innovations" on public.innovations;
create policy "Approved users read published innovations" on public.innovations for select to authenticated
  using (is_relevant and public.market_radar_is_approved());
drop policy if exists "Public can read active companies" on public.companies;
create policy "Approved users read active companies" on public.companies for select to authenticated
  using (is_active and public.market_radar_is_approved());
drop policy if exists "Public can read active categories" on public.innovation_categories;
create policy "Approved users read categories" on public.innovation_categories for select to authenticated
  using (public.market_radar_is_approved());
drop policy if exists "Public can read sources linked to innovations" on public.innovation_sources;
create policy "Approved users read innovation sources" on public.innovation_sources for select to authenticated
  using (public.market_radar_is_approved() and exists(select 1 from public.innovations i where i.id=innovation_id and i.is_relevant));
drop policy if exists "Public can read categories linked to innovations" on public.innovation_category_links;
create policy "Approved users read category links" on public.innovation_category_links for select to authenticated
  using (public.market_radar_is_approved() and exists(select 1 from public.innovations i where i.id=innovation_id and i.is_relevant));
drop policy if exists "Public can read weekly reports" on public.weekly_reports;
create policy "Approved users read weekly reports" on public.weekly_reports for select to authenticated
  using (public.market_radar_is_approved());
drop policy if exists "Public can read report items" on public.weekly_report_items;
create policy "Approved users read report items" on public.weekly_report_items for select to authenticated
  using (public.market_radar_is_approved());
drop policy if exists "Public can read source metadata" on public.sources;
create policy "Approved users read source metadata" on public.sources for select to authenticated
  using (public.market_radar_is_approved());
drop policy if exists "Public can read source check status" on public.source_checks;
create policy "Approved users read source checks" on public.source_checks for select to authenticated
  using (public.market_radar_is_approved());
drop policy if exists "Public can read monitoring run status" on public.monitoring_runs;
create policy "Approved users read monitoring runs" on public.monitoring_runs for select to authenticated
  using (public.market_radar_is_approved());
drop policy if exists "Public can read startup candidates" on public.startup_candidates;
create policy "Approved users read startup candidates" on public.startup_candidates for select to authenticated
  using (public.market_radar_is_approved() and review_status in ('candidate','accepted','tracked'));
drop policy if exists "Public can read settings" on public.settings;
create policy "Approved users read settings" on public.settings for select to authenticated
  using (public.market_radar_is_approved() and key in ('score_weights','brand'));

drop policy if exists "Users manage own favorites" on public.favorites;
create policy "Users manage own favorites" on public.favorites for all to authenticated
  using (public.market_radar_is_approved() and user_id=auth.uid())
  with check (public.market_radar_is_approved() and user_id=auth.uid());

-- Prevent stale pre-block JWT roles from granting private workspace access.
drop policy if exists "Authorized analysts read notes" on public.user_notes;
drop policy if exists "Authorized analysts write notes" on public.user_notes;
drop policy if exists "Authorized analysts update notes" on public.user_notes;
drop policy if exists "Authorized analysts delete notes" on public.user_notes;
create policy "Approved analysts manage own notes" on public.user_notes for all to authenticated
  using (public.market_radar_current_role() in ('analyst','admin') and user_id=auth.uid())
  with check (public.market_radar_current_role() in ('analyst','admin') and user_id=auth.uid());
drop policy if exists "Users manage own projects" on public.projects;
create policy "Approved users manage own projects" on public.projects for all to authenticated
  using (public.market_radar_is_approved() and owner_id=auth.uid())
  with check (public.market_radar_is_approved() and owner_id=auth.uid());

-- Preserve original service_role access; grant only app-required operations.
revoke all on public.companies,public.sources,public.source_checks,public.innovation_categories,
  public.innovations,public.innovation_sources,public.innovation_category_links,
  public.weekly_reports,public.weekly_report_items,public.monitoring_runs,public.startup_candidates,
  public.settings,public.favorites,public.user_notes,public.projects from anon;
revoke insert,update,delete on public.companies,public.sources,public.source_checks,public.innovation_categories,
  public.innovations,public.innovation_sources,public.innovation_category_links,
  public.weekly_reports,public.weekly_report_items,public.monitoring_runs,public.startup_candidates,public.settings from authenticated;
grant select on public.companies,public.sources,public.source_checks,public.innovation_categories,
  public.innovations,public.innovation_sources,public.innovation_category_links,
  public.weekly_reports,public.weekly_report_items,public.monitoring_runs,public.startup_candidates,
  public.settings to authenticated;
grant select,insert,delete on public.favorites to authenticated;
grant select,insert,update,delete on public.user_notes,public.projects to authenticated;

do $$
begin
  alter table public.innovation_candidates
    drop constraint if exists innovation_candidates_triage_status_check;
exception when undefined_object then null;
end $$;
alter table public.innovation_candidates
  add constraint innovation_candidates_triage_status_check
  check (triage_status in ('pending','accepted','rejected','promoted','deferred','duplicate'));

revoke all on function public.enforce_tipsport_registration() from public,anon,authenticated;
revoke all on function public.create_market_radar_profile() from public,anon,authenticated;
revoke all on function public.admin_set_user_account(uuid,text,text) from public,anon;
grant execute on function public.admin_set_user_account(uuid,text,text) to authenticated;
revoke all on function public.request_market_radar_verification_code() from public,anon;
grant execute on function public.request_market_radar_verification_code() to authenticated;
revoke all on function public.admin_approve_market_radar_account(uuid,text,boolean) from public,anon;
grant execute on function public.admin_approve_market_radar_account(uuid,text,boolean) to authenticated;
revoke all on function public.market_radar_current_role(),public.market_radar_is_approved() from public,anon;
grant execute on function public.market_radar_current_role(),public.market_radar_is_approved() to authenticated;
revoke all on public.innovation_candidates from anon;
revoke insert,update,delete on public.innovation_candidates from authenticated;
grant select on public.innovation_candidates to authenticated;
grant update (title,url,category,classification,classification_reason,triage_status,ai_analysis,relevance_score,relevance_reason,is_interesting)
  on public.innovation_candidates to authenticated;

create or replace function public.publish_innovation_candidate(candidate_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  candidate public.innovation_candidates%rowtype;
  existing_id uuid;
  analysis jsonb;
  new_id uuid;
  score_value integer;
  approved_images jsonb;
begin
  if auth.uid() is null or public.market_radar_current_role() <> 'admin' then
    raise exception 'Schválený administrátor je vyžadován.';
  end if;
  if not public.market_radar_is_approved() then
    raise exception 'Účet není schválený.';
  end if;
  select c.* into candidate
  from public.innovation_candidates c
  where c.id=candidate_id
  for update;
  if not found then raise exception 'Kandidát nebyl nalezen.'; end if;
  select id into existing_id from public.innovations where public.innovations.candidate_id=candidate.id;
  if existing_id is not null then return existing_id; end if;
  if candidate.triage_status<> 'accepted'
     or candidate.classification not in ('confirmed_launch','announced_future','existing_feature','older_product') then
    raise exception 'Kandidát musí být schválen a klasifikován před publikací.';
  end if;
  if candidate.url is null or candidate.url !~* '^https?://[^/[:space:]]+' then
    raise exception 'Před publikací je nutný platný konkrétní HTTP(S) zdroj.';
  end if;
  analysis:=coalesce(candidate.ai_analysis,'{}'::jsonb);
  if jsonb_typeof(analysis->'product_images')='array' then
    if exists (select 1 from jsonb_array_elements(analysis->'product_images') i
      where i->'usage_confirmed'='true'::jsonb and (
        coalesce(i->>'url','') !~* '^https?://[^/[:space:]]+' or
        coalesce(i->>'source_url','') !~* '^https?://[^/[:space:]]+' or
        nullif(trim(i->>'license'),'') is null)) then
      raise exception 'Každý schválený obrázek vyžaduje URL, přímý zdroj a licenci/oprávnění.';
    end if;
    select coalesce(jsonb_agg(i),'[]'::jsonb) into approved_images
      from jsonb_array_elements(analysis->'product_images') i where i->'usage_confirmed'='true'::jsonb;
  else approved_images:='[]'::jsonb;
  end if;
  score_value:=case
    when candidate.relevance_score between 0 and 100 then candidate.relevance_score
    when jsonb_typeof(analysis->'score')='number' and (analysis->>'score')::numeric between 0 and 100
      then round((analysis->>'score')::numeric)::integer
    else null
  end;
  insert into public.innovations (
    company_id,candidate_id,title,summary,description,how_it_works,what_is_original,
    problem_solved,user_benefit,tipsport_fit,implementation_effort,responsible_gambling_impact,
    score,score_type,score_breakdown,verification_status,market,published_at,discovered_at,
    source_url,product_image_url,product_image_source_url,product_image_attribution,
    product_image_license,product_image_usage_confirmed,product_images,is_relevant
  ) values (
    candidate.company_id,candidate.id,candidate.title,
    coalesce(analysis->>'summary',''),
    coalesce(analysis->>'description',candidate.content_text,''),
    coalesce(analysis->>'how_it_works',''),
    coalesce(analysis->>'what_is_original',''),
    coalesce(analysis->>'problem_solved',''),
    coalesce(analysis->>'user_benefit',''),
    coalesce(analysis->>'tipsport_fit',''),
    analysis->>'implementation_effort',
    case when analysis->>'responsible_gambling_impact' in ('positive','neutral','review_required','negative','not_assessed')
      then analysis->>'responsible_gambling_impact' else 'not_assessed' end,
    score_value,
    case when candidate.relevance_score is not null then 'manual' else 'automatic' end,
    coalesce(analysis->'score_breakdown','{}'::jsonb),
    candidate.classification,
    coalesce(analysis->>'market',''),
    candidate.published_at,candidate.discovered_at,candidate.url,
    approved_images->0->>'url',approved_images->0->>'source_url',
    approved_images->0->>'attribution',approved_images->0->>'license',
    jsonb_array_length(approved_images)>0,approved_images,
    true
  ) returning id into new_id;
  if candidate.category is not null then
    insert into public.innovation_category_links (innovation_id,category_id)
    select new_id,c.id from public.innovation_categories c where c.name=candidate.category
    on conflict do nothing;
  end if;
  if candidate.source_id is not null then
    insert into public.innovation_sources(innovation_id,source_id,candidate_id)
    values(new_id,candidate.source_id,candidate.id) on conflict do nothing;
  end if;
  insert into public.innovation_sources(innovation_id,source_id,candidate_id)
  select new_id,s.id,candidate.id
  from public.sources s
  where s.url=candidate.url
  on conflict do nothing;
  insert into public.innovation_images(innovation_id,candidate_id,url,source_url,attribution,license,usage_confirmed,approval_status,created_by,approved_by,approved_at)
  select new_id,candidate.id,i->>'url',i->>'source_url',i->>'attribution',i->>'license',true,'approved',auth.uid(),auth.uid(),now()
  from jsonb_array_elements(approved_images) i
  on conflict do nothing;
  update public.innovation_candidates
  set triage_status='promoted',reviewed_by=auth.uid(),reviewed_at=now()
  where id=candidate.id;
  return new_id;
end;
$$;
revoke all on function public.publish_innovation_candidate(uuid) from public,anon;
grant execute on function public.publish_innovation_candidate(uuid) to authenticated;

commit;
