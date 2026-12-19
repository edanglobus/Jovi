-- B229 acceptance: the login log, not tied to a business (Edan, issue #130).
-- Spec: agent-os/specs/2026-12-18-1645-login-events-log
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

grant usage on schema extensions to jovi_api;

-- Runs one query as a role and answers its boolean, or false when it fails (also when the table
-- or function is missing, so a red run fails each test instead of stopping the file). Reads of
-- the log go through it too, as the owner (current_user), for the same reason.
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

-- Runs one statement as a role and answers its SQLSTATE, or 'ok'.
create function pg_temp.state_as(who text, statement text) returns text
language plpgsql as $$
begin
  execute format('set local role %I', who);
  execute statement;
  reset role;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

select ok(
  to_regclass('audit.login_events') is not null
  and not exists (
    select 1
      from (values ('anon'), ('authenticated'), ('jovi_api')) r(who)
      cross join (values ('select'), ('insert'), ('update'), ('delete')) p(action)
     where has_table_privilege(r.who, 'audit.login_events', p.action)
  )
  and (select c.relrowsecurity from pg_class c where c.oid = to_regclass('audit.login_events'))
  and not exists (select 1 from pg_policies
                   where schemaname = 'audit' and tablename = 'login_events'),
  'Given anon, authenticated or jovi_api, when they select, insert, update or delete audit.login_events directly, then they are refused'
);

select is(
  (select array_agg(a.attname::text order by a.attnum)
     from pg_attribute a
    where a.attrelid = to_regclass('audit.login_events') and a.attnum > 0
      and not a.attisdropped),
  array['id', 'user_id', 'method', 'occurred_at', 'device_hmac'],
  'Given audit.login_events, when its columns are read, then they are only id, user_id, method, occurred_at and device_hmac (no phone, code, address, token or raw device id; B262 adds device_hmac)'
);

select ok(
  to_regprocedure('audit.record_login(uuid,text)') is not null
  and (select p.prosecdef and p.proconfig @> array['search_path=""']
         from pg_proc p where p.oid = to_regprocedure('audit.record_login(uuid,text)'))
  and pg_temp.state_as('jovi_api', $$
    select audit.record_login('00000000-0000-0000-0000-0000000229a1', 'sms_code')
  $$) = 'ok'
  and pg_temp.as_role(current_user, $$
    select count(*) = 1 from audit.login_events
     where user_id = '00000000-0000-0000-0000-0000000229a1'
       and method = 'sms_code'
       and occurred_at = now()
  $$),
  'Given jovi_api, when it runs audit.record_login for a user with method sms_code, then one row holds that user id, that method and the database time'
);

select ok(
  to_regprocedure('audit.record_login(uuid,text)') is not null
  and not has_function_privilege('anon', 'audit.record_login(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'audit.record_login(uuid,text)', 'execute')
  and not pg_temp.as_role('authenticated', $$
    select audit.record_login('00000000-0000-0000-0000-0000000229a2', 'sms_code') is null
  $$),
  'Given anon or authenticated, when they run audit.record_login, then they are refused'
);

select ok(
  pg_temp.state_as('jovi_api', $$
    select audit.record_login('00000000-0000-0000-0000-0000000229a3', 'SMS code; drop')
  $$) = '23514'
  and pg_temp.as_role(current_user, $$
    select count(*) = 0 from audit.login_events
     where user_id = '00000000-0000-0000-0000-0000000229a3'
  $$),
  'Given a method that is not a lower case word, when audit.record_login runs, then it is refused (23514) and no row is written'
);

-- As the table owner, the strongest role the app could reach: the triggers still refuse.
select ok(
  to_regclass('audit.login_events') is not null
  and pg_temp.state_as(current_user, $$update audit.login_events set method = 'x'$$) = 'P0001'
  and pg_temp.state_as(current_user, $$delete from audit.login_events$$) = 'P0001'
  and pg_temp.state_as(current_user, $$truncate audit.login_events$$) = 'P0001'
  and pg_temp.as_role(current_user, $$select count(*) = 1 from audit.login_events$$),
  'Given a login row, when the owner updates, deletes or truncates audit.login_events, then the database refuses (append-only)'
);

select * from finish();
rollback;
