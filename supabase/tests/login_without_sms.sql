-- B132 acceptance: contact phone only, create business without a verified phone, and the email
-- code and login tables only for jovi_api. Spec: agent-os/specs/2026-12-15-0510-login-without-sms
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- People who signed up by email: Supabase users with a placeholder email and no phone. Each test
-- has its own ids (see learnings: shared transaction in the red step).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000132a1', null, null),
  ('00000000-0000-0000-0000-0000000132a2', null, null),
  ('00000000-0000-0000-0000-0000000132a3', '+15550132003', null),
  ('00000000-0000-0000-0000-0000000132a4', null, null);

-- Runs one statement as the owner and answers its SQLSTATE, or 'ok' (a red run keeps going).
create function pg_temp.state_of(statement text) returns text
language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Runs one query as a role and answers its boolean, or false when it fails.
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

grant usage on schema extensions to jovi_api, anon, authenticated;

-- Phone rules

select is(
  array[
    pg_temp.state_of($$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000132a1', '+15550132001', 'Ann')$$),
    pg_temp.state_of($$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000132a2', '+15550132001', 'Ben')$$)
  ],
  array['ok', 'ok'],
  'Given two people, when both save the same contact phone, then both saves work (choice 6)'
);

select is(
  pg_temp.state_of($$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000132a3', '+15550132099', 'Cal')$$),
  'ok',
  'Given a person, when they save a contact phone, then no verified auth phone is needed (choice 6)'
);

-- Dee signed up with no phone at all; she is a live identity user.
-- Into a table, not a bare select: a bare 'ok' row reads as a TAP line to pg_prove.
create temp table dee_saved as
  select pg_temp.state_of($$insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000132a4', null, 'Dee')$$) as state;

create function pg_temp.create_as_dee() returns text
language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000132a4', 'role', 'authenticated')::text, true);
  set local role jovi_api;
  answer := identity.create_business('00000000-0000-0000-0000-0000000132b4', 'Dee Locks', 'America/Chicago', 40::smallint);
  reset role;
  return answer ->> 'outcome';
exception when others then
  return sqlstate;
end
$$;
grant execute on function pg_temp.create_as_dee() to jovi_api;

select is(
  pg_temp.create_as_dee(),
  'created',
  'Given a signed-up person with no verified phone, when they create a business, then it is created (no `phone_not_verified`)'
);

-- Permissions

create temp table b132_tables (name text) on commit drop;
insert into b132_tables values
  ('identity.email_codes'), ('identity.email_verify_attempts'), ('identity.user_logins');

select ok(
  (select count(*) = 3 from b132_tables
    where to_regclass(name) is not null
      and (select relrowsecurity from pg_class where oid = to_regclass(name)))
  and not exists (
    select 1
      from b132_tables t
      cross join (values ('anon'), ('authenticated')) r(who)
      cross join (values ('select'), ('insert'), ('update'), ('delete')) p(action)
     where to_regclass(t.name) is not null
       and has_table_privilege(r.who, t.name, p.action)
  )
  and not pg_temp.as_role('anon', 'select count(*) >= 0 from identity.email_codes')
  and not pg_temp.as_role('authenticated', 'select count(*) >= 0 from identity.email_codes')
  and not pg_temp.as_role('authenticated', 'select count(*) >= 0 from identity.user_logins'),
  'Given any client role, when it reads the email code table, then nothing is returned'
);

-- The new definer functions: email codes, login emails and hashes, sign up and reset.
select ok(
  exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'identity' and p.prosecdef and p.proname like 'email\_%')
  and not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      cross join (values ('anon'), ('authenticated')) r(who)
     where n.nspname = 'identity'
       and p.prosecdef
       and p.proname ~ '^(email_|user_login|sign_up|password_reset|login_by)'
       and has_function_privilege(r.who, p.oid, 'EXECUTE')),
  'Given the `anon` or `authenticated` role, when it calls the new definer functions, then it is refused'
);

select * from finish();
rollback;
