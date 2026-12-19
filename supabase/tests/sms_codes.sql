-- B42 acceptance: SMS code tables and the phone lookup are only for jovi_api.
-- Spec: agent-os/specs/2026-12-14-2030-sms-code-limits
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Ann is a live person, Rex was removed. Each test has its own ids (see learnings: shared
-- transaction in the red step).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000042a1', '+15550042001', now()),
  ('00000000-0000-0000-0000-0000000042a2', '+15550042002', now()),
  ('00000000-0000-0000-0000-0000000042a3', '+15550042003', now());
insert into identity.users (id, phone, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000042a1', '+15550042001', 'Ann', null),
  ('00000000-0000-0000-0000-0000000042a2', '+15550042002', 'Rex', now()),
  ('00000000-0000-0000-0000-0000000042a3', '+15550042003', 'Sam', null);

-- Runs one query as a role and answers its boolean, or false when it fails (also when a table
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

-- Runs one statement as the owner and answers its SQLSTATE, or 'ok'.
create function pg_temp.state_of(statement text) returns text
language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

create temp table b42_tables (name text) on commit drop;
insert into b42_tables values
  ('identity.sms_codes'), ('identity.sms_verify_attempts'), ('identity.login_emails');
grant usage on schema extensions to jovi_api;

select ok(
  (select count(*) = 3 from b42_tables where to_regclass(name) is not null)
  and not exists (
    select 1
      from b42_tables t
      cross join (values ('anon'), ('authenticated')) r(who)
      cross join (values ('select'), ('insert'), ('update'), ('delete')) p(action)
     where to_regclass(t.name) is not null
       and has_table_privilege(r.who, t.name, p.action)
  ),
  'Given anon or authenticated, when they select, insert, update or delete identity.sms_codes, identity.sms_verify_attempts or identity.login_emails, then they are refused'
);

-- ADR 0014: the API role runs functions only, never a table (business_isolation.sql test 8).
create temp table b42_functions (sig text) on commit drop;
insert into b42_functions values
  ('identity.sms_delete_old(timestamptz)'),
  ('identity.sms_send_counts(text,text,timestamptz,timestamptz)'),
  ('identity.sms_add_code(text,text,text,timestamptz,timestamptz)'),
  ('identity.sms_newest_code(text)'), ('identity.sms_add_wrong_try(uuid)'),
  ('identity.sms_mark_used(uuid,timestamptz)'),
  ('identity.sms_try_verify_call(text,timestamptz,timestamptz,integer)'),
  ('identity.sms_release_code(uuid,timestamptz)'),
  ('identity.login_email_of(uuid)'), ('identity.save_login_email(uuid,text)'),
  ('identity.user_id_by_phone(text)'), ('identity.phone_is_removed(text)');

select ok(
  (select count(*) = 3 from b42_tables where to_regclass(name) is not null)
  and not exists (
    select 1 from b42_tables t
     where to_regclass(t.name) is not null
       and (has_any_column_privilege('jovi_api', t.name, 'SELECT, INSERT, UPDATE, REFERENCES')
            or has_table_privilege('jovi_api', t.name, 'DELETE, TRUNCATE, TRIGGER'))
  )
  and (select count(*) = 12 from b42_functions f
        where to_regprocedure(f.sig) is not null
          and has_function_privilege('jovi_api', to_regprocedure(f.sig), 'execute')
          and (select p.prosecdef and p.proconfig @> array['search_path=""']
                 from pg_proc p where p.oid = to_regprocedure(f.sig)))
  -- One statement per step: a later step must see the earlier one's rows.
  and pg_temp.as_role('jovi_api', $$
    select count(*) = 1
      from identity.save_login_email('00000000-0000-0000-0000-0000000042a3',
                                     '0193b6a0-7c00-7000-8000-0000000042a3@login.invalid')
  $$)
  and pg_temp.as_role('jovi_api', $$
    select identity.login_email_of('00000000-0000-0000-0000-0000000042a3')
           = '0193b6a0-7c00-7000-8000-0000000042a3@login.invalid'
  $$)
  and pg_temp.as_role('jovi_api', $$
    select count(*) = 1
      from identity.sms_add_code(repeat('a', 64), repeat('b', 64), repeat('c', 64), now(),
                                 now() + interval '10 minutes')
  $$)
  and pg_temp.as_role('jovi_api', $$
    select (select by_phone = 1 and by_ip = 1
              from identity.sms_send_counts(repeat('a', 64), repeat('b', 64),
                                            now() - interval '1 hour', date_trunc('day', now())))
       and (select count(*) = 1 from identity.sms_newest_code(repeat('a', 64)))
  $$)
  -- A claimed code goes back to unspent when minting fails, only if it is still that claim.
  and pg_temp.as_role('jovi_api', $$
    select count(*) = 1
      from identity.sms_mark_used((select id from identity.sms_newest_code(repeat('a', 64))),
                                  '2026-12-14T15:00:00Z')
  $$)
  and pg_temp.as_role('jovi_api', $$
    select count(*) = 1
      from identity.sms_release_code((select id from identity.sms_newest_code(repeat('a', 64))),
                                     '2026-12-14T15:00:00Z')
  $$)
  and pg_temp.as_role('jovi_api', $$
    select used_at is null from identity.sms_newest_code(repeat('a', 64))
  $$)
  and pg_temp.as_role('jovi_api', $$
    select identity.sms_try_verify_call(repeat('b', 64), now(), now() - interval '15 minutes', 1)
  $$)
  and not pg_temp.as_role('jovi_api', $$
    select identity.sms_try_verify_call(repeat('b', 64), now(), now() - interval '15 minutes', 1)
  $$),
  'Given jovi_api, when it uses those tables, then it has no table privilege and reads and writes them only through the definer functions'
);

select ok(
  (select count(*) = 3
     from b42_tables t
     join pg_class c on c.oid = to_regclass(t.name)
    where c.relrowsecurity)
  and not exists (select 1 from b42_tables t
                    join pg_policies p on format('%I.%I', p.schemaname, p.tablename) = t.name),
  'Given the three tables, when RLS is checked, then RLS is on and there is no policy'
);

select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.user_id_by_phone('+15550042001') = '00000000-0000-0000-0000-0000000042a1'::uuid
       and identity.user_id_by_phone('+15550042002') is null
       and identity.user_id_by_phone('+15550042999') is null
  $$)
  and exists (
    select 1 from pg_proc
     where proname = 'user_id_by_phone' and pronamespace = 'identity'::regnamespace
  )
  and not exists (
    select 1 from pg_proc
     where proname = 'user_id_by_phone' and pronamespace = 'identity'::regnamespace
       and (has_function_privilege('authenticated', oid, 'execute')
            or has_function_privilege('anon', oid, 'execute'))
  ),
  'Given identity.user_id_by_phone, when jovi_api calls it, then it returns only the id of a live user with that phone; authenticated cannot call it'
);

-- Interim answer until issue #130: a phone held only by removed people gets no session.
select ok(
  pg_temp.as_role('jovi_api', $$
    select identity.phone_is_removed('+15550042002')
       and not identity.phone_is_removed('+15550042001')
       and not identity.phone_is_removed('+15550042999')
  $$)
  and not exists (
    select 1 from pg_proc
     where proname = 'phone_is_removed' and pronamespace = 'identity'::regnamespace
       and (has_function_privilege('authenticated', oid, 'execute')
            or has_function_privilege('anon', oid, 'execute'))
  ),
  'Given identity.phone_is_removed, when jovi_api calls it, then it is true only for a phone held by removed people alone; authenticated cannot call it'
);

select is(
  array[
    pg_temp.state_of($$insert into identity.login_emails (user_id, email)
      values ('00000000-0000-0000-0000-0000000042a1', '0193b6a0-7c00-7000-8000-0000000042a1@login.invalid')$$),
    pg_temp.state_of($$insert into identity.login_emails (user_id, email)
      values ('00000000-0000-0000-0000-0000000042a2', 'rex@example.com')$$),
    pg_temp.state_of($$insert into identity.login_emails (user_id, email)
      values ('00000000-0000-0000-0000-0000000042a2', '0193b6a0-7c00-7000-8000-0000000042a1@login.invalid')$$)
  ],
  array['ok', '23514', '23505'],
  'Given identity.login_emails, when an email not ending in @login.invalid or a second row with the same email is inserted, then it is refused'
);

-- B150: the no-live-code path calls sms_add_wrong_try with an id no row has, so both paths do
-- the same database work. Spec: agent-os/specs/2026-12-15-1626-sms-login-hardening
create temp table b150_before on commit drop as
  select id, wrong_tries, used_at, replaced_at from identity.sms_codes;

select ok(
  pg_temp.as_role('jovi_api', $$
    select count(*) = 1
      from identity.sms_add_wrong_try('00000000-0000-0000-0000-000000000000')
  $$)
  and (select count(*) > 0 from b150_before)
  and not exists (
    (select id, wrong_tries, used_at, replaced_at from identity.sms_codes
     except select * from b150_before)
    union all
    (select * from b150_before
     except select id, wrong_tries, used_at, replaced_at from identity.sms_codes)
  ),
  'Given Postgres, when identity.sms_add_wrong_try gets the no-code id, then no row changes and no error'
);

select * from finish();
rollback;
