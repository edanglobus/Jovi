-- B68 acceptance: delete old idempotency keys with pg_cron.
-- Spec: agent-os/specs/2026-12-15-0059-idempotency-cleanup
-- The cron job runs the cleanup as the database owner, with no caller.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Fixtures, written as the database owner. Ann owns business A, Bob owns business B. Each has a
-- key claimed 25 hours ago and one claimed 23 hours ago.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000068a1', '+15550006801', now()),
  ('00000000-0000-0000-0000-0000000068b1', '+15550006802', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000068a1', '+15550006801', 'Ann'),
  ('00000000-0000-0000-0000-0000000068b1', '+15550006802', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000680a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000680b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000068ad', '00000000-0000-0000-0000-00000000680a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000068bd', '00000000-0000-0000-0000-00000000680b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000680a'::uuid, '00000000-0000-0000-0000-0000000068ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000680b', '00000000-0000-0000-0000-0000000068bd', key
    from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000000680a', '00000000-0000-0000-0000-0000000068a1', '00000000-0000-0000-0000-0000000068ad'),
  ('00000000-0000-0000-0000-00000000680b', '00000000-0000-0000-0000-0000000068b1', '00000000-0000-0000-0000-0000000068bd');
insert into platform.idempotency_keys (id, business_id, user_id, key, request_hash, answer, created_at) values
  ('00000000-0000-0000-0000-0000000068f1', '00000000-0000-0000-0000-00000000680a', '00000000-0000-0000-0000-0000000068a1',
   '00000000-0000-4000-8000-000000006801', repeat('a', 64), '{"job": "Carla, 1 Main St"}', now() - interval '25 hours'),
  ('00000000-0000-0000-0000-0000000068f2', '00000000-0000-0000-0000-00000000680a', '00000000-0000-0000-0000-0000000068a1',
   '00000000-0000-4000-8000-000000006802', repeat('a', 64), '{"job": 2}', now() - interval '23 hours'),
  ('00000000-0000-0000-0000-0000000068f3', '00000000-0000-0000-0000-00000000680b', '00000000-0000-0000-0000-0000000068b1',
   '00000000-0000-4000-8000-000000006803', repeat('b', 64), '{"job": 3}', now() - interval '25 hours'),
  ('00000000-0000-0000-0000-0000000068f4', '00000000-0000-0000-0000-00000000680b', '00000000-0000-0000-0000-0000000068b1',
   '00000000-0000-4000-8000-000000006804', repeat('b', 64), '{"job": 4}', now() - interval '23 hours');

grant usage on schema extensions to jovi_api;

-- Runs the cleanup as the owner. Null while the function is missing, so each line fails alone.
create function pg_temp.cleanup() returns integer language plpgsql as $$
declare
  deleted integer;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select platform.delete_old_idempotency_keys()' into deleted;
  return deleted;
exception when undefined_function then
  return null;
end
$$;

-- True when the cleanup is refused (42501) for that role, signed in as that person.
create function pg_temp.refused_as(r text, person uuid) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', r)::text, true);
  execute format('set local role %I', r);
  execute 'select platform.delete_old_idempotency_keys()';
  reset role;
  return false;
exception when others then
  return sqlstate = '42501';
end
$$;

-- Cleanup ------------------------------------------------------------------------------------------

-- The cleanup runs in its own statement: a query can't see deletes made by a function it calls.
create temp table first_run as select pg_temp.cleanup() as deleted;

select is(
  array[(select deleted::text from first_run),
        (select string_agg(id::text, ',' order by id) from platform.idempotency_keys
          where business_id in ('00000000-0000-0000-0000-00000000680a', '00000000-0000-0000-0000-00000000680b'))],
  array['2', '00000000-0000-0000-0000-0000000068f2,00000000-0000-0000-0000-0000000068f4'],
  'Given keys in business A and B claimed 25 hours ago and 23 hours ago, when platform.delete_old_idempotency_keys() runs, then the 25-hour keys are gone, the 23-hour keys stay, and it answers 2'
);

select is(
  pg_temp.cleanup(),
  0,
  'Given the cleanup just ran, when it runs again, then it deletes nothing, answers 0 and does not fail'
);

select results_eq(
  $$select count(*)::int, bool_and(before ->> 'answer' = 'changed'), bool_and(actor_user_id is null)
      from audit.log
     where action = 'platform.idempotency_keys.delete'
       and row_id = '00000000-0000-0000-0000-0000000068f1'$$,
  $$values (1, true, true)$$,
  'Given an old key is deleted, when the audit log is read, then it has one platform.idempotency_keys.delete row for it with answer logged as "changed" and no actor'
);

reset role;
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000068a1', 'role', 'authenticated')::text, true);
set local role jovi_api;
select is(
  platform.claim_idempotency_key('00000000-0000-0000-0000-00000000680a', '00000000-0000-4000-8000-000000006801', repeat('a', 64)),
  '{"outcome": "new"}'::jsonb,
  'Given an old key was deleted, when the same caller claims the same key again, then the answer is new'
);
reset role;
select set_config('request.jwt.claims', '', true);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'delete-old-idempotency-keys'$$,
  $$values ('delete-old-idempotency-keys', '17 * * * *', 'select platform.delete_old_idempotency_keys()')$$,
  'Given the migrations ran, when cron.job is read, then exactly one job delete-old-idempotency-keys runs select platform.delete_old_idempotency_keys() on schedule 17 * * * *'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  array[pg_temp.refused_as('authenticated', '00000000-0000-0000-0000-0000000068a1'),
        pg_temp.refused_as('anon', null),
        pg_temp.refused_as('jovi_api', '00000000-0000-0000-0000-0000000068a1')],
  array[true, true, true],
  'Given a signed-in user, anon or the API role jovi_api, when they run platform.delete_old_idempotency_keys(), then it is refused (42501)'
);

select * from finish();
rollback;
