-- Run after all migrations in the disposable PostgreSQL fixture only.
-- No data from production is used. Simulates PostgREST roles and auth.uid(),
-- not the actual Supabase Auth HTTP service.
begin;

insert into auth.users(id,email,raw_app_meta_data) values
 ('00000000-0000-0000-0000-000000000001','admin@tipsport.cz','{"role":"admin","account_status":"active"}'),
 ('00000000-0000-0000-0000-000000000002','reviewer@tipsport.cz','{"role":"admin","account_status":"active"}'),
 ('00000000-0000-0000-0000-000000000003','other@tipsport.cz','{}');
do $$ begin
  if (select count(*) from public.market_radar_profiles where role='user' and account_status='pending') <> 3 then
    raise exception 'Profile bootstrap trusted unverified metadata';
  end if;
  begin
    insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000004','invalid@tipsport.cz.fake');
    raise exception 'Outside-domain registration allowed' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    update auth.users set email='invalid@example.com' where id='00000000-0000-0000-0000-000000000002';
    raise exception 'Email change allowed' using errcode='XX000';
  exception when raise_exception then null; end;
end $$;

update public.market_radar_profiles set role='admin',account_status='active',identity_verified_at=now()
where user_id='00000000-0000-0000-0000-000000000001';
insert into public.innovation_candidates(id,title,url,classification,triage_status,ai_analysis)
values('00000000-0000-0000-0000-000000000010','Test innovation','https://example.test/article',
 'confirmed_launch','accepted','{"product_images":[{"url":"https://example.test/a.png","source_url":"https://example.test/article","license":"test licensed","usage_confirmed":true},{"url":"https://example.test/b.png","source_url":"https://example.test/article","license":"test licensed","usage_confirmed":true},{"url":"https://example.test/c.png","usage_confirmed":false}]}');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"app_metadata":{"role":"admin","account_status":"active"}}',true);
do $$ begin
  if public.market_radar_current_role()<>'none' or exists (select 1 from public.companies)
     or exists (select 1 from public.innovation_candidates)
     or (select count(*) from public.market_radar_profiles)<>1 then
    raise exception 'Pending account accessible data or trusted stale JWT';
  end if;
  begin
    update public.market_radar_profiles set role='admin',account_status='active';
    raise exception 'Profile escalation allowed' using errcode='XX000';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_innovation_candidate('00000000-0000-0000-0000-000000000010');
    raise exception 'Pending user publication allowed' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform public.admin_set_user_account('00000000-0000-0000-0000-000000000002','active','admin');
    raise exception 'Pending user activates itself' using errcode='XX000';
  exception when raise_exception then null; end;
end $$;
select set_config('test.challenge', public.request_market_radar_verification_code(), true);
do $$ begin
  begin
    perform public.request_market_radar_verification_code();
    raise exception 'Code generation cooldown ignored' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform count(*) from public.market_radar_verification_codes;
    raise exception 'Code hash table leaked' using errcode='XX000';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ begin
  begin
    perform public.admin_set_user_account('00000000-0000-0000-0000-000000000001','blocked',null);
    raise exception 'Last admin blocked' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform public.admin_set_user_account('00000000-0000-0000-0000-000000000002','active',null);
    raise exception 'Pending account activated without code' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform public.admin_approve_market_radar_account('00000000-0000-0000-0000-000000000002',current_setting('test.challenge'),false);
    raise exception 'Independent identity check bypassed' using errcode='XX000';
  exception when raise_exception then null; end;
  if public.admin_approve_market_radar_account('00000000-0000-0000-0000-000000000002','wrong',true) then
    raise exception 'Wrong code approved';
  end if;
  if not public.admin_approve_market_radar_account('00000000-0000-0000-0000-000000000002',current_setting('test.challenge'),true) then
    raise exception 'Correct code rejected';
  end if;
  begin
    perform public.admin_approve_market_radar_account('00000000-0000-0000-0000-000000000002',current_setting('test.challenge'),true);
    raise exception 'Code replay permitted' using errcode='XX000';
  exception when raise_exception then null; end;
  perform public.admin_set_user_account('00000000-0000-0000-0000-000000000002',null,'analyst');
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  if public.market_radar_current_role()<>'analyst' or not exists(select 1 from public.companies) then
    raise exception 'Approved account cannot read dashboard';
  end if;
  begin
    perform public.publish_innovation_candidate('00000000-0000-0000-0000-000000000010');
    raise exception 'Analyst published innovation directly' using errcode='XX000';
  exception when raise_exception then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ declare new_id uuid; begin
  new_id := public.publish_innovation_candidate('00000000-0000-0000-0000-000000000010');
  if (select count(*) from public.innovation_images where innovation_id=new_id)<>2 then
    raise exception 'Incorrect image publication';
  end if;
  if (select source_url from public.innovations where id=new_id) <> 'https://example.test/article' then
    raise exception 'Direct article URL lost';
  end if;
  if public.publish_innovation_candidate('00000000-0000-0000-0000-000000000010')<>new_id then
    raise exception 'Publication is not idempotent';
  end if;
  insert into public.favorites(user_id,innovation_id) values(auth.uid(),new_id);
  perform set_config('test.innovation',new_id::text,true);
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  if exists(select 1 from public.favorites) then raise exception 'Other user favorites leaked'; end if;
  insert into public.favorites(user_id,innovation_id) values(auth.uid(),current_setting('test.innovation')::uuid);
  if (select count(*) from public.favorites)<>1 then raise exception 'Own favorites missing'; end if;
  begin
    delete from public.favorites where user_id='00000000-0000-0000-0000-000000000001';
    if found then raise exception 'Other user favorite deleted'; end if;
  end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ begin
  perform public.admin_set_user_account('00000000-0000-0000-0000-000000000002','blocked',null);
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$ begin
  if public.market_radar_current_role()<>'none' or exists(select 1 from public.innovations)
      or exists(select 1 from public.innovation_images) or exists(select 1 from public.projects) or exists(select 1 from public.favorites) then
    raise exception 'Blocked account still has access';
  end if;
  begin
    insert into public.projects(name,owner_id) values ('unauthorized','00000000-0000-0000-0000-000000000002');
    raise exception 'Blocked account can create projects' using errcode='XX000';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
