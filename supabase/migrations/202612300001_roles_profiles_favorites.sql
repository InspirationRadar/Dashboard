create extension if not exists pgcrypto;

create table if not exists public.market_radar_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  first_name text not null default '',
  last_name text not null default '',
  role text not null default 'user' check (role in ('user','analyst','admin')),
  account_status text not null default 'pending' check (account_status in ('pending','active','rejected','blocked')),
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
       case when u.raw_app_meta_data->>'role' in ('admin','analyst') then u.raw_app_meta_data->>'role' else 'user' end,
       case when u.raw_app_meta_data->>'role' in ('admin','analyst') then 'active' else 'pending' end,
       coalesce(u.created_at,now()),
       u.last_sign_in_at
from auth.users u
on conflict (user_id) do nothing;

create or replace function public.market_radar_current_role()
returns text
language sql
stable
security definer
set search_path=''
as $$
  select coalesce((select p.role from public.market_radar_profiles p
                   where p.user_id=auth.uid() and p.account_status='active'), 'none');
$$;

create or replace function public.market_radar_is_approved()
returns boolean
language sql
stable
security definer
set search_path=''
as $$
  select exists (
    select 1 from public.market_radar_profiles p
    where p.user_id=auth.uid()
      and p.account_status='active'
      and p.role in ('user','analyst','admin')
  );
$$;

create or replace function public.enforce_tipsport_registration()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if new.email is null or lower(split_part(new.email,'@',2)) <> 'tipsport.cz' then
    raise exception 'Registrace je povolena pouze pro e-mailovou doménu @tipsport.cz.';
  end if;
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data,'{}'::jsonb)
    || jsonb_build_object('role','user','account_status','pending');
  return new;
end;
$$;

drop trigger if exists enforce_tipsport_registration on auth.users;
create trigger enforce_tipsport_registration
before insert on auth.users
for each row execute function public.enforce_tipsport_registration();

create or replace function public.create_market_radar_profile()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  insert into public.market_radar_profiles (
    user_id,email,first_name,last_name,role,account_status,registered_at,last_sign_in_at
  ) values (
    new.id,coalesce(new.email,''),
    coalesce(new.raw_user_meta_data->>'first_name',''),
    coalesce(new.raw_user_meta_data->>'last_name',''),
    'user','pending',coalesce(new.created_at,now()),new.last_sign_in_at
  ) on conflict (user_id) do update set
    email=excluded.email,
    first_name=coalesce(nullif(excluded.first_name,''),market_radar_profiles.first_name),
    last_name=coalesce(nullif(excluded.last_name,''),market_radar_profiles.last_name),
    last_sign_in_at=excluded.last_sign_in_at,
    updated_at=now();
  return new;
end;
$$;

drop trigger if exists create_market_radar_profile on auth.users;
create trigger create_market_radar_profile
after insert on auth.users
for each row execute function public.create_market_radar_profile();

create or replace function public.admin_set_user_account(
  target_user_id uuid,
  new_status text default null,
  new_role text default null
)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  role_value text;
begin
  select public.market_radar_current_role() into role_value;
  if role_value <> 'admin' then raise exception 'Administrátorská oprávnění jsou vyžadována.'; end if;
  if target_user_id = auth.uid() and new_role is not null and new_role <> 'admin' then
    raise exception 'Administrátor nemůže změnit vlastní roli na nižší oprávnění.';
  end if;
  if new_status is not null and new_status not in ('pending','active','rejected','blocked') then
    raise exception 'Neplatný stav účtu.';
  end if;
  if new_role is not null and new_role not in ('user','analyst','admin') then
    raise exception 'Neplatná role.';
  end if;
  update public.market_radar_profiles
  set account_status=coalesce(new_status,account_status),
      role=coalesce(new_role,role),
      updated_at=now()
  where user_id=target_user_id;
  if not found then raise exception 'Uživatel nebyl nalezen.'; end if;
  insert into public.market_radar_admin_actions(actor_id,target_user_id,action,details)
  values (auth.uid(),target_user_id,'account_update',jsonb_build_object('status',new_status,'role',new_role));
end;
$$;

create or replace function public.admin_create_verification_code(target_user_id uuid)
returns text
language plpgsql
security definer
set search_path=''
as $$
declare
  code text;
  code_hash text;
begin
  if public.market_radar_current_role() <> 'admin' then raise exception 'Administrátorská oprávnění jsou vyžadována.'; end if;
  if not exists(select 1 from public.market_radar_profiles where user_id=target_user_id and account_status='pending') then
    raise exception 'Jednorázový kód lze vytvořit pouze pro čekající účet.';
  end if;
  code := lpad(floor(random()*1000000)::text,6,'0');
  code_hash := encode(digest(code,'sha256'),'hex');
  update public.market_radar_verification_codes set used_at=coalesce(used_at,now())
  where user_id=target_user_id and used_at is null and expires_at>now();
  insert into public.market_radar_verification_codes(user_id,code_hash,expires_at,created_by)
  values (target_user_id,code_hash,now()+interval '15 minutes',auth.uid());
  insert into public.market_radar_admin_actions(actor_id,target_user_id,action,details)
  values (auth.uid(),target_user_id,'verification_code_created',jsonb_build_object('expires_minutes',15));
  return code;
end;
$$;

create or replace function public.admin_consume_verification_code(target_user_id uuid, supplied_code text)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  matched uuid;
begin
  if public.market_radar_current_role() <> 'admin' then raise exception 'Administrátorská oprávnění jsou vyžadována.'; end if;
  select id into matched
  from public.market_radar_verification_codes
  where user_id=target_user_id
    and code_hash=encode(digest(supplied_code,'sha256'),'hex')
    and used_at is null
    and expires_at>now()
  order by created_at desc limit 1
  for update;
  if matched is null then return false; end if;
  update public.market_radar_verification_codes set used_at=now() where id=matched;
  insert into public.market_radar_admin_actions(actor_id,target_user_id,action,details)
  values (auth.uid(),target_user_id,'identity_code_verified',jsonb_build_object('verified',true));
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
create policy "Users update own profile names" on public.market_radar_profiles for update to authenticated
  using (user_id=auth.uid())
  with check (user_id=auth.uid() and role=(select role from public.market_radar_profiles where user_id=auth.uid()) and account_status=(select account_status from public.market_radar_profiles where user_id=auth.uid()));

drop policy if exists "Admin read audit" on public.market_radar_admin_actions;
create policy "Admin read audit" on public.market_radar_admin_actions for select to authenticated
  using (public.market_radar_current_role()='admin');

drop policy if exists "Admin read verification codes" on public.market_radar_verification_codes;
create policy "Admin read verification codes" on public.market_radar_verification_codes for select to authenticated
  using (public.market_radar_current_role()='admin');

drop policy if exists "Approved read innovation images" on public.innovation_images;
create policy "Approved read innovation images" on public.innovation_images for select to authenticated
  using (approval_status='approved' and public.market_radar_is_approved());
drop policy if exists "Analysts manage candidate images" on public.innovation_images;
create policy "Analysts manage candidate images" on public.innovation_images for all to authenticated
  using (public.market_radar_current_role() in ('analyst','admin'))
  with check (public.market_radar_current_role() in ('analyst','admin'));

drop policy if exists "Public can read innovation candidates" on public.innovation_candidates;
drop policy if exists "Authorized analysts read innovation candidates" on public.innovation_candidates;
drop policy if exists "Authorized analysts update innovation candidates" on public.innovation_candidates;
create policy "Analysts read innovation candidates" on public.innovation_candidates for select to authenticated
  using (public.market_radar_current_role() in ('analyst','admin'));
create policy "Analysts update innovation candidates" on public.innovation_candidates for update to authenticated
  using (public.market_radar_current_role() in ('analyst','admin'))
  with check (public.market_radar_current_role() in ('analyst','admin'));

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
  using (public.market_radar_is_approved());
drop policy if exists "Public can read categories linked to innovations" on public.innovation_category_links;
create policy "Approved users read category links" on public.innovation_category_links for select to authenticated
  using (public.market_radar_is_approved());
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
  using (public.market_radar_is_approved());
drop policy if exists "Public can read settings" on public.settings;
create policy "Approved users read settings" on public.settings for select to authenticated
  using (public.market_radar_is_approved());

drop policy if exists "Users manage own favorites" on public.favorites;
create policy "Users manage own favorites" on public.favorites for all to authenticated
  using (public.market_radar_is_approved() and user_id=auth.uid())
  with check (public.market_radar_is_approved() and user_id=auth.uid());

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
revoke all on function public.admin_create_verification_code(uuid) from public,anon;
grant execute on function public.admin_create_verification_code(uuid) to authenticated;
revoke all on function public.admin_consume_verification_code(uuid,text) from public,anon;
grant execute on function public.admin_consume_verification_code(uuid,text) to authenticated;
revoke all on public.innovation_candidates from anon;
revoke insert,update,delete on public.innovation_candidates from authenticated;
grant select on public.innovation_candidates to authenticated;
grant update (title,url,category,classification,classification_reason,triage_status,ai_analysis,relevance_score,relevance_reason,is_interesting,reviewed_by,reviewed_at)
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
begin
  if auth.uid() is null or public.market_radar_current_role() not in ('analyst','admin') then
    raise exception 'Schválený analytik nebo administrátor je vyžadován.';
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
  if candidate.url is null or candidate.url !~* '^https?://' then
    raise exception 'Před publikací je nutný platný konkrétní HTTP(S) zdroj.';
  end if;
  analysis:=coalesce(candidate.ai_analysis,'{}'::jsonb);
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
    case when coalesce((analysis->>'product_image_usage_confirmed')::boolean,false) then analysis->>'product_image_url' else null end,
    case when coalesce((analysis->>'product_image_usage_confirmed')::boolean,false) then analysis->>'product_image_source_url' else null end,
    case when coalesce((analysis->>'product_image_usage_confirmed')::boolean,false) then analysis->>'product_image_attribution' else null end,
    case when coalesce((analysis->>'product_image_usage_confirmed')::boolean,false) then analysis->>'product_image_license' else null end,
    coalesce((analysis->>'product_image_usage_confirmed')::boolean,false),
    case when coalesce((analysis->>'product_image_usage_confirmed')::boolean,false)
      and jsonb_typeof(analysis->'product_images')='array' then analysis->'product_images' else '[]'::jsonb end,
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
  from jsonb_array_elements(coalesce(analysis->'product_images','[]'::jsonb)) i
  where coalesce((analysis->>'product_image_usage_confirmed')::boolean,false)
    and i->>'url' ~* '^https?://'
  on conflict do nothing;
  update public.innovation_candidates
  set triage_status='promoted',reviewed_by=auth.uid(),reviewed_at=now()
  where id=candidate.id;
  return new_id;
end;
$$;
revoke all on function public.publish_innovation_candidate(uuid) from public,anon;
grant execute on function public.publish_innovation_candidate(uuid) to authenticated;
