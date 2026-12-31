-- Disposable DB only; never execute in production.
begin;
insert into public.sources(id,name,url,source_type,frequency,is_active,permitted) values
 ('10000000-0000-0000-0000-000000000001','Test RSS','https://example.test/test-feed','industry_media','daily',true,true),
 ('10000000-0000-0000-0000-000000000002','Blocked RSS','https://example.test/blocked','industry_media','daily',false,false);
insert into public.innovation_candidates(id,source_id,title,url,content_text,published_at,discovered_image_urls) values
 ('10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000001','Betano uvedlo novou funkci','https://example.test/article/1',
  'Betano uvedlo novou bezplatnou funkci pro skupiny přátel.','now','["https://example.test/approved.png","https://example.test/unapproved.png"]'),
 ('10000000-0000-0000-0000-000000000012','10000000-0000-0000-0000-000000000002','Betano uvedlo novou funkci','https://example.test/article/2',
  'Betano uvedlo novou bezplatnou funkci pro skupiny přátel.','now','[]'),
 ('10000000-0000-0000-0000-000000000013','10000000-0000-0000-0000-000000000001','Betano uvedlo novou funkci','https://example.test/article/3',
  'Betano uvedlo novou bezplatnou funkci pro skupiny přátel.','now','[]'),
 ('10000000-0000-0000-0000-000000000014','10000000-0000-0000-0000-000000000001','Zápas skončil vítězstvím domácích','https://example.test/article/4',
  'Domácí vyhráli utkání a získali titul.','now','[]'),
 ('10000000-0000-0000-0000-000000000015','10000000-0000-0000-0000-000000000001','Betano uvedlo novou funkci','https://example.test/article/5',
  'Betano uvedlo novou bezplatnou funkci pro skupiny přátel.','now','[]'),
 ('10000000-0000-0000-0000-000000000016','10000000-0000-0000-0000-000000000001','Betano uvedlo novou funkci','https://example.test/article/6',
  'Betano uvedlo novou bezplatnou funkci pro skupiny přátel.','now','[]');
update public.innovation_candidates set local_analysis_state='exception', ai_analysis='{"model":"legacy"}'
where id='10000000-0000-0000-0000-000000000013';
insert into public.market_radar_image_permissions(image_url,source_url,attribution,license)
  values ('https://example.test/approved.png','https://example.test/article/1','Synthetic fixture','Test permission');
select set_config('test.local_company',(select id::text from public.companies where name='Betano'),true);
select set_config('test.local_analysis',jsonb_build_object(
 'quality_version','2','screening_decision','product_innovation','screening_reason','Doložená nová funkce.',
 'company','Betano','classification','confirmed_launch','category','Komunita','title','Testovací novinka',
 'evidence','Betano uvedlo novou bezplatnou funkci pro skupiny přátel.',
 'summary','Testovací doložené shrnutí komunitní funkce.','what_is_original','Nová bezplatná skupinová funkce.',
 'user_benefit','Skupiny pro přátele podporují komunikaci.','tipsport_fit','Inspirace pro nesázkovou komunitu.',
 'responsible_gambling_impact','neutral','score',100,'summary_quality','generated','language','cs',
 'score_breakdown',(select jsonb_object_agg(k,jsonb_build_object('score',80,'rationale','Doložené testovací odůvodnění.')) from
 (values ('tipsport_relevance'),('originality'),('user_benefit'),('project_fit'),('technical_feasibility')) d(k))
)::text,true);

do $$ begin
  if has_function_privilege('authenticated','public.market_radar_publish_local_candidate(uuid,uuid,jsonb)','EXECUTE') or
     has_function_privilege('anon','public.market_radar_publish_local_candidate(uuid,uuid,jsonb)','EXECUTE') then
    raise exception 'Browser can call automatic publication';
  end if;
end $$;

set local role service_role;
do $$ declare new_id uuid; begin
  begin
    perform public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000012',current_setting('test.local_company')::uuid,current_setting('test.local_analysis')::jsonb);
    raise exception 'Unpermitted source published' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000016',null,current_setting('test.local_analysis')::jsonb-'quality_version');
    raise exception 'Old workflow bypassed new filter' using errcode='XX000';
  exception when raise_exception then null; end;
  if public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000014',null,
      current_setting('test.local_analysis')::jsonb||jsonb_build_object('screening_decision','news','evidence','')) is not null then
    raise exception 'Ordinary sports news was published';
  end if;
  if public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000015',null,
      current_setting('test.local_analysis')::jsonb||jsonb_build_object('evidence','Invented evidence not in the original article.')) is not null then
    raise exception 'Unsupported feature was published';
  end if;
  begin
    perform public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000016',null,
      current_setting('test.local_analysis')::jsonb||jsonb_build_object('summary_quality','unavailable'));
    raise exception 'Failed Czech summary was published' using errcode='XX000';
  exception when raise_exception then null; end;
  perform set_config('test.low_innovation',public.market_radar_publish_local_candidate(
    '10000000-0000-0000-0000-000000000013',null,
    current_setting('test.local_analysis')::jsonb||jsonb_build_object('category','not-in-catalog','classification','existing_feature',
      'screening_decision','transferable_feature','score_breakdown','{}'::jsonb,'responsible_gambling_impact','negative')
    )::text,true);
  new_id:=public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000011',current_setting('test.local_company')::uuid,current_setting('test.local_analysis')::jsonb);
  if new_id is null or new_id<>public.market_radar_publish_local_candidate('10000000-0000-0000-0000-000000000011',current_setting('test.local_company')::uuid,current_setting('test.local_analysis')::jsonb) then
    raise exception 'Auto-publish is not idempotent';
  end if;
  perform set_config('test.local_innovation',new_id::text,true);
end $$;
reset role;
do $$ declare new_id uuid:=current_setting('test.local_innovation')::uuid; begin
  if not exists(select 1 from public.innovations i join public.innovation_category_links l on l.innovation_id=i.id
    join public.innovation_categories c on c.id=l.category_id where i.id=current_setting('test.low_innovation')::uuid
    and i.company_id is null and i.is_relevant and i.score is null and i.verification_status='existing_feature'
    and i.responsible_gambling_impact='negative' and c.name='Ostatní inspirace') then
    raise exception 'Low score, cross-industry feature or missing catalog entry was improperly rejected';
  end if;
  if not exists(select 1 from public.innovations where id=new_id and publication_method='local_ai'
    and score=80 and source_url='https://example.test/article/1') then
    raise exception 'Wrong publication method, score or source';
  end if;
  if (select count(*) from public.innovation_images where innovation_id=new_id)<>1 or
     not exists(select 1 from public.innovation_images where innovation_id=new_id and url='https://example.test/approved.png' and approval_status='approved') then
    raise exception 'Incorrect image permission enforcement';
  end if;
  if not exists(select 1 from public.innovation_category_links where innovation_id=new_id) or
     not exists(select 1 from public.innovation_sources where innovation_id=new_id) then
    raise exception 'Links missing';
  end if;
  if (select count(*) from public.innovation_candidates where id in ('10000000-0000-0000-0000-000000000014','10000000-0000-0000-0000-000000000015') and local_analysis_state='filtered')<>2 then
    raise exception 'Automatic filter did not persist terminal decision';
  end if;
  if exists(select 1 from public.innovations where candidate_id in ('10000000-0000-0000-0000-000000000014','10000000-0000-0000-0000-000000000015','10000000-0000-0000-0000-000000000016')) then
    raise exception 'Filtered news or failed output created a card';
  end if;
end $$;
-- Simulate legacy automatic cards: one manually hidden, one later recognized as news.
update public.innovations set is_relevant=false where id=current_setting('test.local_innovation')::uuid;
update public.innovation_candidates set ai_analysis=ai_analysis-'quality_version'
where id in ('10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000013');
set local role service_role;
do $$ declare refreshed uuid; begin
  refreshed:=public.market_radar_publish_local_candidate(
    '10000000-0000-0000-0000-000000000011',current_setting('test.local_company')::uuid,
    current_setting('test.local_analysis')::jsonb||jsonb_build_object('summary','Aktualizované české shrnutí komunitní funkce.'));
  if refreshed<>current_setting('test.local_innovation')::uuid then raise exception 'Refresh changed the original identity'; end if;
  if public.market_radar_publish_local_candidate(
    '10000000-0000-0000-0000-000000000013',null,
    current_setting('test.local_analysis')::jsonb||jsonb_build_object('screening_decision','news','evidence','')) is not null then
    raise exception 'Legacy news was not filtered';
  end if;
end $$;
reset role;
do $$ begin
  if not exists(select 1 from public.innovations where id=current_setting('test.local_innovation')::uuid
      and not is_relevant and summary='Aktualizované české shrnutí komunitní funkce.') then
    raise exception 'Refresh overwrote visibility or failed to update summary';
  end if;
  if not exists(select 1 from public.innovations where id=current_setting('test.low_innovation')::uuid and not is_relevant) then
    raise exception 'Legacy news was deleted or remains visible';
  end if;
  if (select count(*) from public.innovation_images where innovation_id=current_setting('test.local_innovation')::uuid)<>1 then
    raise exception 'Refresh duplicated images';
  end if;
end $$;
rollback;
