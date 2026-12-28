-- One-time reset for the Orbit application tables in the public schema.
-- This intentionally removes imported articles and all per-user read state.
-- No CASCADE is used: unrelated dependent objects cause the transaction to fail.
begin;

drop table if exists public.user_innovation_state;
drop table if exists public.innovations;
drop table if exists public.innovation_sources;
drop table if exists public.monitor_status;

commit;
