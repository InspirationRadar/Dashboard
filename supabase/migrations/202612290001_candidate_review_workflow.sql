begin;

alter table public.innovation_candidates
  add column if not exists relevance_score integer,
  add column if not exists relevance_reason text,
  add column if not exists is_interesting boolean not null default false,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.innovation_candidates
  drop constraint if exists innovation_candidates_relevance_score_check;
alter table public.innovation_candidates
  add constraint innovation_candidates_relevance_score_check
  check (relevance_score between 0 and 100);

alter table public.innovations
  alter column score drop not null,
  alter column score drop default;
alter table public.innovations
  add column if not exists product_image_source_url text,
  add column if not exists product_image_attribution text,
  add column if not exists product_image_license text,
  add column if not exists product_image_usage_confirmed boolean not null default false,
  add column if not exists product_images jsonb not null default '[]'::jsonb;

alter table public.companies
  add column if not exists logo_usage_confirmed boolean not null default false;

drop policy if exists "Public can read innovation candidates" on public.innovation_candidates;
drop policy if exists "Authorized analysts read innovation candidates" on public.innovation_candidates;
drop policy if exists "Authorized analysts update innovation candidates" on public.innovation_candidates;

revoke all on public.innovation_candidates from anon;
revoke insert, update, delete on public.innovation_candidates from authenticated;
grant select on public.innovation_candidates to authenticated;
grant update (triage_status, category, classification, classification_reason, ai_analysis, relevance_score, relevance_reason, is_interesting)
  on public.innovation_candidates to authenticated;

create policy "Authorized analysts read innovation candidates"
  on public.innovation_candidates for select to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst', 'admin'));
create policy "Authorized analysts update innovation candidates"
  on public.innovation_candidates for update to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst', 'admin'))
  with check (auth.jwt() -> 'app_metadata' ->> 'role' in ('analyst', 'admin'));

create or replace function public.set_innovation_candidate_reviewer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.triage_status is distinct from old.triage_status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_innovation_candidate_reviewer on public.innovation_candidates;
create trigger set_innovation_candidate_reviewer
  before update on public.innovation_candidates
  for each row execute function public.set_innovation_candidate_reviewer();
revoke all on function public.set_innovation_candidate_reviewer() from public, anon, authenticated;

create or replace function public.publish_innovation_candidate(candidate_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate public.innovation_candidates%rowtype;
  existing_innovation_id uuid;
  analysis jsonb;
  new_innovation_id uuid;
  score_value integer;
begin
  if auth.uid() is null or coalesce(auth.jwt() -> 'app_metadata' ->> 'role','none') <> 'admin' then
    raise exception 'Oprávnění analytika nebo administrátora je vyžadováno.';
  end if;

  select * into candidate
  from public.innovation_candidates
  where id = candidate_id
  for update;

  if not found then
    raise exception 'Kandidát nebyl nalezen.';
  end if;

  select id into existing_innovation_id
  from public.innovations
  where public.innovations.candidate_id = candidate.id;

  if existing_innovation_id is not null then
    return existing_innovation_id;
  end if;

  if candidate.triage_status <> 'accepted'
     or candidate.classification not in ('confirmed_launch', 'announced_future', 'existing_feature', 'older_product') then
    raise exception 'Kandidát musí být schválen a ověřen před publikací.';
  end if;

  analysis := coalesce(candidate.ai_analysis, '{}'::jsonb);
  score_value := case
    when jsonb_typeof(analysis -> 'score') = 'number'
      and (analysis ->> 'score')::numeric between 0 and 100
    then round((analysis ->> 'score')::numeric)::integer
    else candidate.relevance_score
  end;

  insert into public.innovations (
    company_id, candidate_id, title, summary, description, how_it_works,
    what_is_original, problem_solved, user_benefit, tipsport_fit,
    implementation_effort, responsible_gambling_impact, score, score_type,
    score_breakdown, verification_status, market, published_at, source_url,
    product_image_url, product_image_source_url, product_image_attribution,
    product_image_license, product_image_usage_confirmed, product_images
  ) values (
    candidate.company_id, candidate.id, candidate.title,
    coalesce(analysis ->> 'summary', ''),
    coalesce(analysis ->> 'description', candidate.content_text, ''),
    coalesce(analysis ->> 'how_it_works', ''),
    coalesce(analysis ->> 'what_is_original', ''),
    coalesce(analysis ->> 'problem_solved', ''),
    coalesce(analysis ->> 'user_benefit', ''),
    coalesce(analysis ->> 'tipsport_fit', ''),
    analysis ->> 'implementation_effort',
    case
      when analysis ->> 'responsible_gambling_impact' in ('positive', 'neutral', 'review_required', 'negative', 'not_assessed')
      then analysis ->> 'responsible_gambling_impact'
      else 'not_assessed'
    end,
    score_value,
    case when candidate.relevance_score is not null then 'manual' else 'automatic' end,
    coalesce(analysis -> 'score_breakdown', '{}'::jsonb),
    candidate.classification,
    coalesce(analysis ->> 'market', ''),
    candidate.published_at,
    candidate.url,
    case when analysis ->> 'product_image_usage_confirmed' = 'true' then analysis ->> 'product_image_url' else null end,
    case when analysis ->> 'product_image_usage_confirmed' = 'true' then analysis ->> 'product_image_source_url' else null end,
    case when analysis ->> 'product_image_usage_confirmed' = 'true' then analysis ->> 'product_image_attribution' else null end,
    case when analysis ->> 'product_image_usage_confirmed' = 'true' then analysis ->> 'product_image_license' else null end,
    coalesce((analysis ->> 'product_image_usage_confirmed')::boolean, false),
    case
      when analysis ->> 'product_image_usage_confirmed' = 'true'
        and jsonb_typeof(analysis -> 'product_images') = 'array'
      then analysis -> 'product_images'
      else '[]'::jsonb
    end
  )
  returning id into new_innovation_id;

  if candidate.category is not null then
    insert into public.innovation_category_links (innovation_id, category_id)
    select new_innovation_id, category.id
    from public.innovation_categories category
    where category.name = candidate.category
    on conflict do nothing;
  end if;

  if candidate.source_id is not null then
    insert into public.innovation_sources (innovation_id, source_id, candidate_id)
    values (new_innovation_id, candidate.source_id, candidate.id)
    on conflict (innovation_id, source_id) do nothing;
  end if;

  update public.innovation_candidates
  set triage_status = 'promoted',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = candidate.id;

  return new_innovation_id;
end;
$$;

revoke all on function public.publish_innovation_candidate(uuid) from public, anon;
grant execute on function public.publish_innovation_candidate(uuid) to authenticated;

commit;
