-- Supplemental setup after schema.sql. Counters contain no document content.
create schema if not exists retrieve_private;
revoke all on schema retrieve_private from public, anon, authenticated;
create table if not exists retrieve_private.ai_daily_usage (
 day date not null,
 scope text not null,
 requests integer not null check(requests between 0 and 100),
 primary key(day,scope)
);
alter table retrieve_private.ai_daily_usage enable row level security;
revoke all on retrieve_private.ai_daily_usage from public, anon, authenticated;

-- Definer is required only to atomically reserve the shared budget without giving
-- users write access to counters. No caller-supplied owner, date, or limit is accepted.
create or replace function retrieve_private.reserve_ai_suggestion() returns boolean
language plpgsql security definer set search_path='' as $$
declare
 caller uuid := auth.uid();
 today date := (now() at time zone 'UTC')::date;
 mine integer;
 total integer;
begin
 if caller is null or not exists(select 1 from auth.users where id=caller and email_confirmed_at is not null and deleted_at is null) then
  raise exception 'Sign in with a confirmed Retrieve account.' using errcode='42501';
 end if;
 -- The same lock covers the account-wide and per-user counters across instances.
 perform pg_advisory_xact_lock(764293817);
 delete from retrieve_private.ai_daily_usage where day < today-7;
 select coalesce(sum(requests),0) into total from retrieve_private.ai_daily_usage where day=today and scope='all';
 select coalesce(sum(requests),0) into mine from retrieve_private.ai_daily_usage where day=today and scope=caller::text;
 if total>=100 or mine>=10 then return false; end if;
 insert into retrieve_private.ai_daily_usage values(today,'all',1)
 on conflict(day,scope) do update set requests=retrieve_private.ai_daily_usage.requests+1;
 insert into retrieve_private.ai_daily_usage values(today,caller::text,1)
 on conflict(day,scope) do update set requests=retrieve_private.ai_daily_usage.requests+1;
 return true;
end $$;
revoke all on function retrieve_private.reserve_ai_suggestion() from public, anon;
grant usage on schema retrieve_private to authenticated;
grant execute on function retrieve_private.reserve_ai_suggestion() to authenticated;
create or replace function public.reserve_ai_suggestion() returns boolean
language sql security invoker set search_path='' as $$
 select retrieve_private.reserve_ai_suggestion();
$$;
revoke all on function public.reserve_ai_suggestion() from public, anon;
grant execute on function public.reserve_ai_suggestion() to authenticated;
-- Explicit default-deny policy: all counter access goes through the bounded helper.
drop policy if exists no_direct_counter_access on retrieve_private.ai_daily_usage;
create policy no_direct_counter_access on retrieve_private.ai_daily_usage
for all to authenticated using(false) with check(false);
