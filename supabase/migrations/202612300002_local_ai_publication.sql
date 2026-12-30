-- Additive migration. Apply only after 202612300001_roles_profiles_favorites.sql.
-- Existing accounts, roles, RLS policies and favorites are untouched.
begin;

alter table public.innovation_candidates
  add column if not exists local_analysis_state text not null default 'queued'
    check (local_analysis_state in ('queued','exception','published')),
  add column if not exists local_analyzed_at timestamptz,
  add column if not exists discovered_image_urls jsonb not null default '[]'::jsonb;
alter table public.innovations
  add column if not exists publication_method text not null default 'manual'
    check (publication_method in ('manual','local_ai'));
create index if not exists local_ai_pending_idx on public.innovation_candidates(discovered_at)
  where triage_status='pending' and local_analysis_state='queued';

-- Image URLs from feeds are leads, not proof of permission.
-- An operator may record explicit per-image authorization here using SQL Editor.
-- No grants to browser users; never infer permission from a model or OG/RSS metadata.
create table if not exists public.market_radar_image_permissions (
  image_url text not null,
  source_url text not null,
  attribution text not null check (length(trim(attribution)) > 0),
  license text not null check (length(trim(license)) > 0),
  recorded_at timestamptz not null default now(),
  primary key (image_url,source_url),
  check (image_url ~* '^https?://[^/[:space:]]+' and source_url ~* '^https?://[^/[:space:]]+')
);
alter table public.market_radar_image_permissions enable row level security;
revoke all on public.market_radar_image_permissions from public,anon,authenticated;

create or replace function public.market_radar_publish_local_candidate(
  p_candidate_id uuid, p_company_id uuid, p_analysis jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare
  candidate public.innovation_candidates%rowtype;
  company public.companies%rowtype;
  existing_id uuid;
  new_id uuid;
  category_id uuid;
  evidence_text text;
  evidence text;
  dim text;
  weight integer;
  total numeric:=0;
  dim_score numeric;
  weighted_score integer;
  score_parts jsonb;
  image_row record;
begin
  -- Execute privilege is restricted to the server workflow (service_role);
  -- existing admin-only publication function is not modified.
  select c.* into candidate from public.innovation_candidates c where c.id=p_candidate_id for update;
  if not found then raise exception 'Kandidát nenalezen.'; end if;
  select i.id into existing_id from public.innovations i where i.candidate_id=candidate.id;
  if existing_id is not null then return existing_id; end if;
  if candidate.triage_status <> 'pending' or candidate.local_analysis_state <> 'queued'
      or candidate.ai_analysis is not null or candidate.reviewed_at is not null then
    raise exception 'Kandidát byl již zpracován nebo ručně upraven.';
  end if;
  perform 1 from public.sources s where s.id=candidate.source_id and s.is_active and s.permitted for share;
  if not found then raise exception 'Zdroj není povolený.'; end if;
  if candidate.url !~* '^https?://[^/[:space:]?#]+/([^[:space:]?#]+|[?](p|id)=.+)' or
      candidate.published_at is null or candidate.published_at < now()-interval '30 days' or
      candidate.published_at > now()+interval '1 day' then
    raise exception 'Chybí konkrétní odkaz nebo aktuální datum zdroje.';
  end if;
  if jsonb_typeof(p_analysis) is distinct from 'object' or
     coalesce(p_analysis->>'classification','') not in ('confirmed_launch','announced_future') or
     coalesce(p_analysis->>'responsible_gambling_impact','') not in ('positive','neutral') then
    raise exception 'Klasifikace nebo dopad vyžaduje kontrolu.';
  end if;
  select c.* into company from public.companies c where c.id=p_company_id and c.is_active;
  if not found then raise exception 'Společnost není v aktivním katalogu.'; end if;
  evidence_text:=lower(regexp_replace(left(candidate.title,500)||' '||left(coalesce(candidate.content_text,''),700),'[[:space:]]+',' ','g'));
  evidence:=lower(regexp_replace(trim(coalesce(p_analysis->>'evidence','')),'[[:space:]]+',' ','g'));
  if length(evidence) not between 25 and 200 or strpos(evidence_text,evidence)=0 or
     strpos(evidence_text,lower(company.name))=0 or
     coalesce(p_analysis->>'company','')<>company.name then
    raise exception 'Novinka nebo společnost nejsou doloženy zdrojovým úryvkem.';
  end if;
  select c.id into category_id from public.innovation_categories c where c.name=p_analysis->>'category';
  if category_id is null then raise exception 'Kategorie není v katalogu.'; end if;
  if length(trim(coalesce(p_analysis->>'summary','')))<12
    or length(trim(coalesce(p_analysis->>'what_is_original','')))<12
    or length(trim(coalesce(p_analysis->>'user_benefit','')))<12
    or length(trim(coalesce(p_analysis->>'tipsport_fit','')))<12 then
    raise exception 'Chybí povinné analytické údaje.';
  end if;
  score_parts:=p_analysis->'score_breakdown';
  if jsonb_typeof(score_parts) is distinct from 'object' then raise exception 'Chybí dílčí skóre.'; end if;
  for dim,weight in select k,w from (values
    ('tipsport_relevance',30),('originality',25),('user_benefit',20),
    ('project_fit',15),('technical_feasibility',10)) as weights(k,w)
  loop
    if jsonb_typeof(score_parts->dim->'score') is distinct from 'number'
       or length(trim(coalesce(score_parts->dim->>'rationale','')))<8 then
      raise exception 'Chybí zdůvodněné dílčí skóre.';
    end if;
    dim_score:=(score_parts->dim->>'score')::numeric;
    if dim_score<0 or dim_score>100 then raise exception 'Neplatné dílčí skóre.'; end if;
    total:=total+dim_score*weight;
  end loop;
  weighted_score:=round(total/100);
  if weighted_score<60 then raise exception 'Skóre vyžaduje ruční kontrolu.'; end if;
  insert into public.innovations (
    company_id,candidate_id,title,summary,description,how_it_works,what_is_original,problem_solved,
    user_benefit,tipsport_fit,implementation_effort,responsible_gambling_impact,score,score_type,
    score_breakdown,verification_status,published_at,discovered_at,source_url,is_relevant,publication_method
  ) values (
    company.id,candidate.id,left(coalesce(nullif(trim(p_analysis->>'title'),''),candidate.title),500),
    left(p_analysis->>'summary',600),left(coalesce(p_analysis->>'description',''),650),
    left(coalesce(p_analysis->>'how_it_works',''),550),left(p_analysis->>'what_is_original',550),
    left(coalesce(p_analysis->>'problem_solved',''),500),left(p_analysis->>'user_benefit',550),
    left(p_analysis->>'tipsport_fit',550),left(p_analysis->>'implementation_effort',400),
    p_analysis->>'responsible_gambling_impact',weighted_score,'automatic',
    score_parts,p_analysis->>'classification',candidate.published_at,candidate.discovered_at,candidate.url,true,'local_ai'
  ) returning id into new_id;
  insert into public.innovation_category_links(innovation_id,category_id) values(new_id,category_id);
  insert into public.innovation_sources(innovation_id,source_id,candidate_id)
    values(new_id,candidate.source_id,candidate.id);
  -- Match the actual discovered image URL and exact article URL to explicit permissions.
  for image_row in select p.* from public.market_radar_image_permissions p
      where p.source_url=candidate.url
      and p.image_url in (select jsonb_array_elements_text(
        case when jsonb_typeof(candidate.discovered_image_urls)='array' then candidate.discovered_image_urls else '[]'::jsonb end))
      limit 4
  loop
    insert into public.innovation_images(innovation_id,candidate_id,url,source_url,attribution,license,
        usage_confirmed,approval_status,approved_at)
      values(new_id,candidate.id,image_row.image_url,image_row.source_url,image_row.attribution,image_row.license,
        true,'approved',now());
  end loop;
  update public.innovation_candidates set
    company_id=company.id, triage_status='promoted', local_analysis_state='published', local_analyzed_at=now(),
    classification=p_analysis->>'classification', category=p_analysis->>'category',
    classification_reason='Automatická AI analýza doložená úryvkem; bez ručního ověření.',
    ai_analysis=p_analysis||jsonb_build_object('score',weighted_score),
    relevance_reason='Automatické vážené hodnocení lokálním modelem.'
    where id=candidate.id;
  return new_id;
end;
$$;
revoke all on function public.market_radar_publish_local_candidate(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.market_radar_publish_local_candidate(uuid,uuid,jsonb) to service_role;

-- An active administrator can hide a published card without deleting the data or favorites.
create or replace function public.market_radar_set_innovation_visibility(p_innovation_id uuid,p_visible boolean)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is null or not public.market_radar_is_approved() or public.market_radar_current_role()<>'admin' then
    raise exception 'Je vyžadován aktivní administrátor.';
  end if;
  update public.innovations set is_relevant=p_visible, updated_at=now() where id=p_innovation_id;
  if not found then raise exception 'Inovace nenalezena.'; end if;
end;
$$;
revoke all on function public.market_radar_set_innovation_visibility(uuid,boolean) from public,anon;
grant execute on function public.market_radar_set_innovation_visibility(uuid,boolean) to authenticated;
commit;
