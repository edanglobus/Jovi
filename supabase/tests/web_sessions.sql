-- B118 acceptance: web "Stay logged in for 30 days", the 30-day hard limit on auth.sessions.not_after.
-- Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
-- The API calls both functions as jovi_api with no caller (like the SMS login functions).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixtures, written as the database owner. Ann (owner) and Tia (tech) are in Key Pro. Bob is
-- in no business. Times are relative to now(), which is fixed for the whole transaction.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000118a1', '+15550118001', now()),
  ('00000000-0000-0000-0000-0000000118a2', '+15550118002', now()),
  ('00000000-0000-0000-0000-0000000118b1', '+15550118011', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000118a1', '+15550118001', 'Ann'),
  ('00000000-0000-0000-0000-0000000118a2', '+15550118002', 'Tia'),
  ('00000000-0000-0000-0000-0000000118b1', '+15550118011', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000001180a', 'Key Pro', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000118ad', '00000000-0000-0000-0000-00000001180a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000118ae', '00000000-0000-0000-0000-00000001180a', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001180a'::uuid, '00000000-0000-0000-0000-0000000118ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001180a', '00000000-0000-0000-0000-0000000118ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001180a', '00000000-0000-0000-0000-0000000118a1', '00000000-0000-0000-0000-0000000118ad', null),
  ('00000000-0000-0000-0000-00000001180a', '00000000-0000-0000-0000-0000000118a2', '00000000-0000-0000-0000-0000000118ae', 35);

-- Sessions: Ann logged in 10 days ago (f1) and 2 days ago (f2, never remembered); Ann's f3 gets
-- an earlier not_after by hand; Bob has one (f4); Tia has one (f5) that she will remember.
insert into auth.sessions (id, user_id, created_at) values
  ('00000000-0000-0000-0000-0000000118f1', '00000000-0000-0000-0000-0000000118a1', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000118f2', '00000000-0000-0000-0000-0000000118a1', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000118f3', '00000000-0000-0000-0000-0000000118a1', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000118f4', '00000000-0000-0000-0000-0000000118b1', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000118f5', '00000000-0000-0000-0000-0000000118a2', now() - interval '4 days');

grant usage on schema extensions to jovi_api;

-- Runs one query as a role and answers its boolean, or false when it fails (also when a column
-- or function is missing, so a red run fails each test instead of stopping the file).
create function pg_temp.as_role(who text, query text) returns boolean
language plpgsql as $$
declare
  answer boolean;
begin
  execute format('set local role %I', who);
  execute query into answer;
  reset role;
  return coalesce(answer, false);
exception when others then
  return false;
end
$$;

-- True only when the query as this role is refused for lack of privilege (SQLSTATE 42501);
-- any other error (a missing function or column) is false, so a red run cannot pass.
create function pg_temp.denied(who text, query text) returns boolean
language plpgsql as $$
begin
  execute format('set local role %I', who);
  execute query;
  reset role;
  return false;
exception when insufficient_privilege then
  reset role;
  return true;
when others then
  reset role;
  return false;
end
$$;

-- The same as the owner (reads auth.sessions.not_after, which only exists after the stub change).
create function pg_temp.check(query text) returns boolean
language plpgsql as $$
declare
  answer boolean;
begin
  execute query into answer;
  return coalesce(answer, false);
exception when others then
  return false;
end
$$;

-- Remember: the cap is the log in time + 30 days.
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f1',
                                         '00000000-0000-0000-0000-0000000118a1')
           = now() - interval '10 days' + interval '720 hours' $$),
  'Given a session created at T, when identity.remember_web_session runs, then it answers T + 30 days'
);
select ok(
  pg_temp.check($$
    select not_after = now() - interval '10 days' + interval '720 hours'
      from auth.sessions where id = '00000000-0000-0000-0000-0000000118f1' $$),
  'Given a session created at T, when identity.remember_web_session runs, then auth.sessions.not_after is T + 30 days'
);

-- Run again: the cap is from log in, so it does not move.
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f1',
                                         '00000000-0000-0000-0000-0000000118a1')
           = now() - interval '10 days' + interval '720 hours' $$),
  'Given a remembered session, when identity.remember_web_session runs again, then not_after does not move'
);
select ok(
  pg_temp.check($$
    with moved as (
      update auth.sessions set not_after = now() + interval '1 day'
       where id = '00000000-0000-0000-0000-0000000118f3' returning 1)
    select count(*) = 1 from moved $$),
  'Fixture: session f3 already ends in 1 day'
);
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f3',
                                         '00000000-0000-0000-0000-0000000118a1')
           = now() + interval '1 day' $$),
  'Given a session whose not_after is earlier than log in + 30 days, when identity.remember_web_session runs, then not_after stays the earlier time (never later)'
);

-- Only the caller's own session.
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f4',
                                         '00000000-0000-0000-0000-0000000118a1') is null $$),
  'Given another user''s session id, when identity.remember_web_session runs, then it answers null'
);
select ok(
  pg_temp.check($$
    select not_after is null from auth.sessions where id = '00000000-0000-0000-0000-0000000118f4' $$),
  'Given another user''s session id, when identity.remember_web_session runs, then it changes nothing'
);

-- Grants: only jovi_api.
select ok(
  coalesce((
    select bool_and(not has_function_privilege('anon', p, 'execute')
                    and not has_function_privilege('authenticated', p, 'execute')
                    and has_function_privilege('jovi_api', p, 'execute'))
           and count(*) = 2
      from unnest(array[to_regprocedure('identity.remember_web_session(uuid,uuid)'),
                        to_regprocedure('identity.web_session_ends_at(uuid,uuid)')]) p
     where p is not null), false),
  'Given anon or authenticated, when they call either of the two functions, then they are refused (only jovi_api may run them)'
);
select ok(
  pg_temp.denied('authenticated', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f2',
                                         '00000000-0000-0000-0000-0000000118a1') $$)
  and pg_temp.check($$
    select not_after is null from auth.sessions where id = '00000000-0000-0000-0000-0000000118f2' $$),
  'Given authenticated, when it calls identity.remember_web_session, then it is refused (42501) and not_after stays unset'
);
select ok(
  pg_temp.denied('anon', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f2',
                                         '00000000-0000-0000-0000-0000000118a1') $$)
  and pg_temp.denied('anon', $$
    select identity.web_session_ends_at('00000000-0000-0000-0000-0000000118f1',
                                        '00000000-0000-0000-0000-0000000118a1') $$)
  and pg_temp.denied('authenticated', $$
    select identity.web_session_ends_at('00000000-0000-0000-0000-0000000118f1',
                                        '00000000-0000-0000-0000-0000000118a1') $$),
  'Given anon or authenticated, when they call either function, then the call is refused for lack of privilege (42501)'
);

-- Ends at.
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.web_session_ends_at('00000000-0000-0000-0000-0000000118f1',
                                        '00000000-0000-0000-0000-0000000118a1')
           = now() - interval '10 days' + interval '720 hours'
       and identity.web_session_ends_at('00000000-0000-0000-0000-0000000118f2',
                                        '00000000-0000-0000-0000-0000000118a1') is null $$),
  'Given a remembered session and one never remembered, when identity.web_session_ends_at runs, then it answers the not_after of the first and null for the second'
);
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.web_session_ends_at('00000000-0000-0000-0000-0000000118ff',
                                        '00000000-0000-0000-0000-0000000118a1') is null
       and to_regprocedure('identity.web_session_ends_at(uuid,uuid)') is not null $$),
  'Given a session already deleted, when identity.web_session_ends_at runs, then it answers null'
);
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.web_session_ends_at('00000000-0000-0000-0000-0000000118f1',
                                        '00000000-0000-0000-0000-0000000118b1') is null $$),
  'Given another user''s id, when identity.web_session_ends_at runs, then it answers null (never another person''s cap)'
);

-- Migration shape.
select is(
  (select array_agg(l.lanname || ' ' || p.prosecdef::text order by p.proname)
     from pg_proc p
     join pg_language l on l.oid = p.prolang
    where p.pronamespace = 'identity'::regnamespace
      and p.proname in ('remember_web_session', 'web_session_ends_at')),
  array['plpgsql true', 'plpgsql true'],
  'Given the migration, then both functions are plpgsql security definer functions (pg_proc.prolang)'
);
select is(
  (select array_agg(n.nspname || '.' || p.proname order by p.proname)
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where p.proname like '%web_session%'),
  array['identity.remember_web_session', 'identity.web_session_ends_at'],
  'Given the migration, then only remember_web_session and web_session_ends_at are new, no end_web_session'
);
select ok(
  coalesce((
    select bool_and(p.prosrc !~* '\mdelete\M'
                    and p.prosrc !~* '\minsert\M'
                    and p.prosrc !~* '\mtruncate\M'
                    and p.prosrc !~* 'update\s+auth\.(?!sessions\M)'
                    and p.prosrc !~* 'update\s+auth\.sessions\s+(\w+\s+)?set\s+(?!not_after\M)'
                    and p.prosrc !~* 'not_after\s*=[^;]*,\s*\w+\s*=')
           and count(*) = 2
      from pg_proc p
     where p.pronamespace = 'identity'::regnamespace
       and p.proname in ('remember_web_session', 'web_session_ends_at')), false),
  'Given the migration, then no function of it deletes or updates any auth table other than auth.sessions.not_after'
);

-- Disable ends it: Tia remembers her session, then Ann disables her (no other business).
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.remember_web_session('00000000-0000-0000-0000-0000000118f5',
                                         '00000000-0000-0000-0000-0000000118a2') is not null $$)
  and pg_temp.check($$
    select set_config('request.jwt.claims',
             json_build_object('sub', '00000000-0000-0000-0000-0000000118a1',
                               'role', 'authenticated')::text, true) is not null $$)
  and pg_temp.as_role('jovi_api', $$
    select (identity.disable_member('00000000-0000-0000-0000-00000001180a',
                                    '00000000-0000-0000-0000-0000000118a2') ->> 'outcome') = 'disabled' $$)
  and pg_temp.as_role('jovi_api', $$
    select identity.web_session_ends_at('00000000-0000-0000-0000-0000000118f5',
                                        '00000000-0000-0000-0000-0000000118a2') is null $$)
  and pg_temp.check($$
    select not exists (select 1 from auth.sessions where id = '00000000-0000-0000-0000-0000000118f5') $$),
  'Given a tech with a remembered session and no other active business, when identity.disable_member runs, then the session is gone and identity.web_session_ends_at answers null'
);

select * from finish();
rollback;
