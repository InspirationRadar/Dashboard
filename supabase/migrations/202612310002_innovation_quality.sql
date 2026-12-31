-- Additive content-quality migration. Existing accounts, favorites and manual publications are unchanged.
begin;
alter table public.innovation_candidates drop constraint if exists innovation_candidates_local_analysis_state_check;
alter table public.innovation_candidates add constraint innovation_candidates_local_analysis_state_check
  check (local_analysis_state in ('queued','exception','published','filtered'));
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
  result_classification text;
  impact text;
  summary_text text;
  category_name text;
  complete_score boolean:=true;
  score_parts jsonb;
  image_row record;
  screening_decision text;
begin
  -- Execute privilege is restricted to the server workflow (service_role);
  -- existing admin-only publication function is not modified.
  select c.* into candidate from public.innovation_candidates c where c.id=p_candidate_id for update;
  if not found then raise exception 'Kandidát nenalezen.'; end if;
  select i.id into existing_id from public.innovations i where i.candidate_id=candidate.id;
  if existing_id is not null then
    -- Re-evaluate only automatic cards from older quality policies. Preserve the ID, manual hiding and favorites.
    if candidate.local_analysis_state <> 'published' or candidate.triage_status <> 'promoted'
      or not exists(select 1 from public.innovations i where i.id=existing_id and i.publication_method='local_ai' and i.score_type='automatic')
      or candidate.ai_analysis->>'quality_version' = '2' then
      return existing_id;
    end if;
  elsif candidate.local_analysis_state='filtered' then
    return null;
  elsif candidate.triage_status <> 'pending' or candidate.local_analysis_state not in ('queued','exception')
      or candidate.reviewed_at is not null then
    raise exception 'Kandidát byl již zpracován nebo ručně upraven.';
  end if;
  perform 1 from public.sources s where s.id=candidate.source_id and s.is_active and s.permitted for share;
  if not found then raise exception 'Zdroj není povolený.'; end if;
  if candidate.url !~* '^https?://[^/@[:space:]?#]+/([^[:space:]?#]+|[?](p|id)=.+)' then
    raise exception 'Chybí konkrétní odkaz.';
  end if;
  if jsonb_typeof(p_analysis) is distinct from 'object' then
    raise exception 'Neplatný formát analýzy.';
  end if;
  if p_analysis->>'quality_version' is distinct from '2' then
    raise exception 'Workflow musí používat aktuální metodiku AI verze 2.';
  end if;
  screening_decision:=p_analysis->>'screening_decision';
  if screening_decision is null or screening_decision not in ('product_innovation','transferable_feature','news','insufficient_evidence') then
    raise exception 'Chybí rozhodnutí o typu obsahu.';
  end if;
  evidence_text:=lower(regexp_replace(left(candidate.title,500)||' '||left(coalesce(candidate.content_text,''),1400),'[[:space:]]+',' ','g'));
  evidence:=lower(regexp_replace(trim(coalesce(p_analysis->>'evidence','')),'[[:space:]]+',' ','g'));
  -- A positive decision needs a verbatim source excerpt. An ungrounded positive is filtered, not published.
  if screening_decision in ('product_innovation','transferable_feature') and
     (length(evidence) not between 25 and 200 or strpos(evidence_text,evidence)=0) then
    screening_decision:='insufficient_evidence';
  end if;
  if screening_decision in ('news','insufficient_evidence') then
    if existing_id is not null then
      update public.innovations set is_relevant=false, updated_at=now() where id=existing_id;
    end if;
    update public.innovation_candidates set
      local_analysis_state='filtered',local_analyzed_at=now(),
      classification=case when screening_decision='news' then 'irrelevant' else 'unverified_candidate' end,
      classification_reason=left(coalesce(p_analysis->>'screening_reason','Automaticky vyřazeno: chybí doložená produktová funkce.'),500),
      ai_analysis=p_analysis||jsonb_build_object('screening_decision',screening_decision,'quality_version','2'),
      relevance_reason='Automaticky vyřazeno z produktového radaru; původní záznam zůstává uložen.'
      where id=candidate.id;
    return null;
  end if;
  if coalesce(p_analysis->>'summary_quality','unavailable') not in ('generated','source_fallback')
    or length(trim(coalesce(p_analysis->>'summary','')))<24 then
    raise exception 'Chybí použitelné české shrnutí; automatická analýza se musí opakovat.';
  end if;
  result_classification:=coalesce(p_analysis->>'classification','unverified_candidate');
  if result_classification not in ('confirmed_launch','announced_future','existing_feature','older_product','unverified_candidate','irrelevant') then
    result_classification:='unverified_candidate';
  end if;
  impact:=coalesce(p_analysis->>'responsible_gambling_impact','not_assessed');
  if impact not in ('positive','neutral','review_required','negative','not_assessed') then impact:='not_assessed'; end if;
  select c.* into company from public.companies c
    where c.id=coalesce(candidate.company_id,p_company_id) and c.is_active;
  if screening_decision='transferable_feature' and result_classification not in ('existing_feature','older_product') then
    result_classification:='existing_feature';
  elsif result_classification='irrelevant' then result_classification:='unverified_candidate';
  end if;
  select c.id,c.name into category_id,category_name from public.innovation_categories c where c.name=p_analysis->>'category';
  if category_id is null then
    select c.id,c.name into category_id,category_name from public.innovation_categories c where c.name='Ostatní inspirace';
  end if;
  summary_text:=left(coalesce(nullif(trim(p_analysis->>'summary'),''),'České shrnutí zatím není k dispozici. Podrobnosti jsou v původním článku.'),600);
  score_parts:=case when jsonb_typeof(p_analysis->'score_breakdown')='object' then p_analysis->'score_breakdown' else '{}'::jsonb end;
  for dim,weight in select k,w from (values
    ('tipsport_relevance',30),('originality',25),('user_benefit',20),
    ('project_fit',15),('technical_feasibility',10)) as weights(k,w)
  loop
    if jsonb_typeof(score_parts->dim->'score') is distinct from 'number'
       or length(trim(coalesce(score_parts->dim->>'rationale','')))<8 then
      complete_score:=false; continue;
    end if;
    dim_score:=(score_parts->dim->>'score')::numeric;
    if dim_score<0 or dim_score>100 then complete_score:=false; continue; end if;
    total:=total+dim_score*weight;
  end loop;
  weighted_score:=case when complete_score and coalesce(p_analysis->>'summary_quality','generated')='generated' then round(total/100) else null end;
  insert into public.innovations (
    company_id,candidate_id,title,summary,description,how_it_works,what_is_original,problem_solved,
    user_benefit,tipsport_fit,implementation_effort,responsible_gambling_impact,score,score_type,
    score_breakdown,verification_status,published_at,discovered_at,source_url,is_relevant,publication_method, original_source_title, image_reference_urls
  ) values (
    company.id,candidate.id,left(coalesce(nullif(trim(p_analysis->>'title'),''),candidate.title),500),
    summary_text,left(coalesce(p_analysis->>'description',''),650),
    left(coalesce(p_analysis->>'how_it_works',''),550),left(coalesce(p_analysis->>'what_is_original',''),550),
    left(coalesce(p_analysis->>'problem_solved',''),500),left(coalesce(p_analysis->>'user_benefit',''),550),
    left(coalesce(p_analysis->>'tipsport_fit',''),550),left(p_analysis->>'implementation_effort',400),
    impact,weighted_score,'automatic',
    score_parts,result_classification,candidate.published_at,candidate.discovered_at,candidate.url,true,'local_ai',candidate.title,candidate.discovered_image_urls
  ) on conflict(candidate_id) do update set
    company_id=excluded.company_id,title=excluded.title,summary=excluded.summary,description=excluded.description,
    how_it_works=excluded.how_it_works,what_is_original=excluded.what_is_original,problem_solved=excluded.problem_solved,
    user_benefit=excluded.user_benefit,tipsport_fit=excluded.tipsport_fit,implementation_effort=excluded.implementation_effort,
    responsible_gambling_impact=excluded.responsible_gambling_impact,score=excluded.score,score_breakdown=excluded.score_breakdown,
    verification_status=excluded.verification_status,original_source_title=excluded.original_source_title,
    image_reference_urls=excluded.image_reference_urls,updated_at=now()
    returning id into new_id;
  if existing_id is not null then
    delete from public.innovation_category_links l where l.innovation_id=new_id;
  end if;
  insert into public.innovation_category_links(innovation_id,category_id) values(new_id,category_id);
  insert into public.innovation_sources(innovation_id,source_id,candidate_id)
    values(new_id,candidate.source_id,candidate.id) on conflict do nothing;
  -- Match exact article and image permissions. An explicit image record is also discovery evidence.
  for image_row in select p.* from public.market_radar_image_permissions p
      where p.source_url=candidate.url and not exists(select 1 from public.innovation_images i where i.innovation_id=new_id and i.url=p.image_url)
      limit 4
  loop
    insert into public.innovation_images(innovation_id,candidate_id,url,source_url,attribution,license,
        usage_confirmed,approval_status,approved_at)
      values(new_id,candidate.id,image_row.image_url,image_row.source_url,image_row.attribution,image_row.license,
        true,'approved',now());
  end loop;
  update public.innovation_candidates set
    company_id=company.id, triage_status='promoted', local_analysis_state='published', local_analyzed_at=now(),
    classification=result_classification, category=category_name,
    classification_reason='Produktová funkce doložena při automatické AI analýze; bez lidského ověření.',
    ai_analysis=p_analysis||jsonb_build_object('score',weighted_score,'classification',result_classification,'category',category_name,'language','cs'),
    relevance_reason='Automatické vážené hodnocení lokálním modelem.'
    where id=candidate.id;
  return new_id;
end;
$$;
revoke all on function public.market_radar_publish_local_candidate(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.market_radar_publish_local_candidate(uuid,uuid,jsonb) to service_role;

commit;
