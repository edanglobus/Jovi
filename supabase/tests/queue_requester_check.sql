-- B225 acceptance: the requester is checked again at claim.
-- Spec: agent-os/specs/2026-12-15-2320-queue-requester-check
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixtures, written as the database owner. Ann owns business A, Bob owns business B. Dan is a
-- tech of business A. Cal was in business A, but his membership is disabled.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000172d1', '+15550017204', now()),
  ('00000000-0000-0000-0000-0000000172a1', '+15550017201', now()),
  ('00000000-0000-0000-0000-0000000172b1', '+15550017202', now()),
  ('00000000-0000-0000-0000-0000000172c1', '+15550017203', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000172d1', '+15550017204', 'Dan'),
  ('00000000-0000-0000-0000-0000000172a1', '+15550017201', 'Ann'),
  ('00000000-0000-0000-0000-0000000172b1', '+15550017202', 'Bob'),
  ('00000000-0000-0000-0000-0000000172c1', '+15550017203', 'Cal');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000001720a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000001720b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000172ad', '00000000-0000-0000-0000-00000001720a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000172ae', '00000000-0000-0000-0000-00000001720a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000172bd', '00000000-0000-0000-0000-00000001720b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001720a'::uuid, '00000000-0000-0000-0000-0000000172ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001720b', '00000000-0000-0000-0000-0000000172bd', key
    from identity.permissions;
-- The technician role holds job rights but not `export.run`.
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172ae', 'job.close');
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172d1', '00000000-0000-0000-0000-0000000172ae'),
  ('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172a1', '00000000-0000-0000-0000-0000000172ad'),
  ('00000000-0000-0000-0000-00000001720b', '00000000-0000-0000-0000-0000000172b1', '00000000-0000-0000-0000-0000000172bd');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172c1', '00000000-0000-0000-0000-0000000172ad', false);

grant usage on schema extensions to jovi_api;

-- Runs one statement as a role signed in as a person, then goes back to the owner. Answers the
-- result text, or the SQLSTATE when it fails ('missing' while the function is not there yet).
create function pg_temp.as_role(r text, person uuid, stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', r)::text, true);
  execute format('set local role %I', r);
  execute stmt into result;
  reset role;
  return result;
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

create function pg_temp.api(stmt text) returns text language sql as $$
  select pg_temp.as_role('jovi_api', null, stmt)
$$;

-- Runs one statement as the owner of the database. Answers the result text, or 'error <SQLSTATE>'
-- so one missing table fails its own test, not the whole file.
create function pg_temp.owner(stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  execute stmt into result;
  return result;
exception when others then
  return 'error ' || sqlstate;
end
$$;

-- Adds a waiting row as the owner of the database for a requester (null: system work), due now.
-- Answers its id, or null when the insert fails (no requested_by column yet).
create function pg_temp.seed(business uuid, requester uuid, tries int, kind text default 'exports.build')
returns uuid language plpgsql as $$
declare
  new_id uuid;
begin
  insert into platform.queue (business_id, kind, payload, tries, requested_by)
  values (business, kind, '{}'::jsonb, tries, requester)
  returning id into new_id;
  return new_id;
exception when others then
  return null;
end
$$;

-- Claims as the API role. Answers the claimed ids in the order answered (null when it fails).
create function pg_temp.claim(max int) returns uuid[] language plpgsql as $$
declare
  ids uuid[];
begin
  perform set_config('request.jwt.claims', '', true);
  set local role jovi_api;
  execute format('select coalesce(array_agg(id), ''{}'') from platform.claim_queue(%s)', max) into ids;
  reset role;
  return ids;
exception when others then
  reset role;
  return null;
end
$$;

create function pg_temp.clear() returns void language plpgsql as $$
begin
  delete from platform.queue;
exception when others then
  null;
end
$$;


select pg_temp.owner($$insert into platform.queue_kinds (kind, action) values ('exports.build', 'export.run') returning kind$$);

-- Ann is also an owner in business B, so her right in B must not save her item in A.
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000001720b', '00000000-0000-0000-0000-0000000172a1', '00000000-0000-0000-0000-0000000172bd');

-- Runs one claim and answers how the row ended: 'answered' or 'not answered', then its state.
create function pg_temp.outcome(row_id uuid) returns text language plpgsql as $$
declare
  ids uuid[];
begin
  ids := pg_temp.claim(10);
  return case when ids is null then 'claim failed' when row_id = any (ids) then 'answered' else 'not answered' end
    || '/' || coalesce((select state from platform.queue where id = row_id), 'no row');
end
$$;

-- Requester saved -------------------------------------------------------------------------------

select is(
  pg_temp.owner($$select concat_ws(' / ',
      (select pg_get_constraintdef(oid) from pg_constraint
        where conrelid = 'platform.queue'::regclass and contype = 'f' and conkey = array[
          (select attnum from pg_attribute where attrelid = 'platform.queue'::regclass and attname = 'requested_by')]),
      (select (not attnotnull)::text from pg_attribute
        where attrelid = 'platform.queue'::regclass and attname = 'requested_by'))$$),
  'FOREIGN KEY (requested_by) REFERENCES identity.users(id) ON DELETE RESTRICT / true',
  'Given the migration ran, when `platform.queue` is read, then `requested_by` references `identity.users (id)` on delete restrict and may be null'
);

select pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
  $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build', '{}')::text$$);
select is(
  pg_temp.owner('select string_agg(requested_by::text, '','') from platform.queue'),
  '00000000-0000-0000-0000-0000000172a1',
  'Given an owner of business A, when `platform.enqueue` runs for A with kind `exports.build`, then the row''s `requested_by` is the owner''s user id'
);

-- Re-check at claim -----------------------------------------------------------------------------

select pg_temp.clear();
create temp table r1 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172a1', 0) as id;
create temp table o1 as select pg_temp.outcome((select id from r1)) as outcome;
select is(
  (select outcome from o1) || '/' || (select tries from platform.queue where id = (select id from r1)),
  'answered/waiting/1',
  'Given a due row whose requester still holds the kind''s action, when `platform.claim_queue` runs, then it is answered with one more try'
);

select pg_temp.clear();
create temp table r2 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172a1', 0) as id;
select pg_temp.owner($$delete from identity.role_permissions
  where role_id = '00000000-0000-0000-0000-0000000172ad' and permission_key = 'export.run' returning 'deleted'$$);
select is(
  array[pg_temp.outcome((select id from r2)),
        pg_temp.owner($$select concat_ws('/', (done_at is not null)::text, (last_error is not null)::text) from platform.queue$$),
        pg_temp.claim(10)::text],
  array['not answered/dropped', 'true/true', '{}'],
  'Given a due row whose requester''s role no longer holds the kind''s action, when `platform.claim_queue` runs, then it is not answered, the row is `dropped` with `done_at` set and an error, and it is never claimed again'
);

-- Business A's owner lost the action above, and Ann still holds it in business B.
select is(
  array[pg_temp.owner($$select string_agg(permission_key, ',') from identity.role_permissions
          where role_id = '00000000-0000-0000-0000-0000000172bd' and permission_key = 'export.run'$$),
        (select pg_temp.outcome(pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172a1', 0)))],
  array['export.run', 'not answered/dropped'],
  'Given a person who is in business A and business B and whose role in A no longer holds the kind''s action, when an item they asked for in A is claimed, then it is `dropped` even though their role in B holds the action'
);

-- Put the right back for the cases below.
insert into identity.role_permissions (business_id, role_id, permission_key)
  values ('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172ad', 'export.run');

select pg_temp.clear();
create temp table r3 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172c1', 0) as id;
select is(
  pg_temp.outcome((select id from r3)),
  'not answered/dropped',
  'Given a due row whose requester''s membership was disabled, when `platform.claim_queue` runs, then the row is `dropped` and not answered'
);

select pg_temp.clear();
create temp table r4 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172a1', 0) as id;
select pg_temp.owner($$delete from platform.queue_kinds where kind = 'exports.build' returning 'deleted'$$);
select is(
  pg_temp.outcome((select id from r4)),
  'not answered/dropped',
  'Given a due row whose kind has no row in `platform.queue_kinds` any more, when `platform.claim_queue` runs, then the row is `dropped` and not answered'
);

select pg_temp.owner($$insert into platform.queue_kinds (kind, action) values ('exports.build', 'export.run') returning kind$$);

select pg_temp.clear();
create temp table r5 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172d1', 5) as id;
select is(
  pg_temp.outcome((select id from r5)),
  'not answered/dropped',
  'Given a due row with 5 tries whose requester no longer holds the kind''s action, when `platform.claim_queue` runs, then the row is `dropped`, not `parked`'
);

select pg_temp.clear();
create temp table r6 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', null, 0) as id;
select is(
  pg_temp.outcome((select id from r6)),
  'answered/waiting',
  'Given a due row with no requester (inserted by SQL as the owner), when `platform.claim_queue` runs, then it is answered as before'
);

select pg_temp.clear();
create temp table r7 as select pg_temp.seed('00000000-0000-0000-0000-00000001720a', '00000000-0000-0000-0000-0000000172d1', 0) as id;
select pg_temp.outcome((select id from r7));
select is(
  array[pg_temp.api(format('select platform.queue_done(%L)::text', (select id from r7))),
        pg_temp.api(format('select platform.queue_failed(%L, %L)', (select id from r7), 'late')),
        pg_temp.owner('select state from platform.queue')],
  array[null, null, 'dropped'],
  'Given a `dropped` row, when `platform.queue_done` or `platform.queue_failed` runs, then the row stays `dropped`'
);

-- Cleanup ---------------------------------------------------------------------------------------

select pg_temp.clear();
insert into platform.queue (business_id, kind, payload, state, done_at, last_error) values
  ('00000000-0000-0000-0000-00000001720a', 'exports.build', '{"age": "old"}', 'dropped', now() - interval '8 days', 'gone'),
  ('00000000-0000-0000-0000-00000001720a', 'exports.build', '{"age": "new"}', 'dropped', now() - interval '6 days', 'gone');
select pg_temp.owner('select platform.clean_outbox_and_queue()::text');
select is(
  pg_temp.owner($$select string_agg(payload->>'age', ',') from platform.queue where state = 'dropped'$$),
  'new',
  'Given a `dropped` row whose `done_at` is more than 7 days old, when `platform.clean_outbox_and_queue` runs, then it is deleted and a newer `dropped` row stays'
);

select is(
  (select array_agg(coalesce(has_function_privilege(r, to_regprocedure('platform.person_can(uuid,uuid,text)'), 'execute')::text, 'missing')
            order by r)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) as r),
  array_fill('false'::text, array[4]),
  'Given `platform.person_can`, when its grants are checked, then `anon`, `authenticated`, `service_role` and `jovi_api` cannot run it'
);

select ok(
  coalesce(pg_get_functiondef(to_regprocedure('platform.can(uuid,text)')) ~ 'person_can', false),
  'Given `platform.can` now calls `platform.person_can`, when the existing `can()`, RLS and queue tests run, then they pass unchanged'
);

select * from finish();
rollback;
