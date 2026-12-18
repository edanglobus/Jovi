-- B172 acceptance: background work queue. Spec: agent-os/specs/2026-12-15-1030-job-queue
-- B200 adds the action check. Spec: agent-os/specs/2026-12-15-1735-queue-hardening
-- B224 reads the action from the kind's row. Spec: agent-os/specs/2026-12-15-2110-queue-kinds-table
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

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

-- Adds a waiting row as the owner of the database, due `n` minutes before row 100. Answers its id.
create function pg_temp.seed(business uuid, n int, tries int, due interval) returns uuid
language plpgsql as $$
declare
  new_id uuid;
begin
  insert into platform.queue (business_id, kind, payload, run_at, created_at, tries)
  values (business, 'exports.build', json_build_object('n', n)::jsonb,
          now() + due - make_interval(mins => 100 - n), now() - make_interval(mins => 100 - n), tries)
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

-- Kind catalog ----------------------------------------------------------------------------------

select is(
  pg_temp.owner($$select concat_ws(' / ',
      (select pg_get_constraintdef(oid) from pg_constraint
        where conrelid = 'platform.queue_kinds'::regclass and contype = 'p'),
      (select pg_get_constraintdef(oid) from pg_constraint
        where conrelid = 'platform.queue_kinds'::regclass and contype = 'f'))$$),
  'PRIMARY KEY (kind) / FOREIGN KEY (action) REFERENCES identity.permissions(key) ON DELETE RESTRICT',
  'Given the migration ran, when `platform.queue_kinds` is read, then it has a `kind` primary key and an `action` that references `identity.permissions (key)` on delete restrict'
);

select is(
  array[pg_temp.owner($$insert into platform.queue_kinds (kind, action) values ('Exports.Build', 'export.run') returning kind$$),
        pg_temp.owner($$insert into platform.queue_kinds (kind, action) values ('exports build', 'export.run') returning kind$$)],
  array['error 23514', 'error 23514'],
  'Given a kind name with capitals or spaces, when it is inserted into `platform.queue_kinds`, then it is refused with 23514'
);

select is(
  pg_temp.owner($$insert into platform.queue_kinds (kind, action) values ('exports.other', 'no.such_action') returning kind$$),
  'error 23503',
  'Given an action that is not in `identity.permissions`, when a kind row with it is inserted, then it is refused with 23503'
);

select is(
  array[pg_temp.as_role('anon', null, 'select count(*)::text from platform.queue_kinds'),
        pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000172a1', 'select count(*)::text from platform.queue_kinds'),
        pg_temp.api('select count(*)::text from platform.queue_kinds')],
  array_fill('42501'::text, array[3]),
  'Given `anon`, `authenticated` or `jovi_api`, when they select from `platform.queue_kinds`, then it is refused with 42501'
);

-- The kind every enqueue below uses; a module's migration adds its own row like this.
select pg_temp.owner($$insert into platform.queue_kinds (kind, action) values ('exports.build', 'export.run') returning kind$$);

-- Queue table and functions ---------------------------------------------------------------------

select pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
  $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build',
      '{"exportId": "e1"}')::text$$);
select is(
  pg_temp.owner($$select string_agg(concat_ws('/', business_id, kind, state, tries, payload::text,
                    (run_at = now())::text), ',') from platform.queue$$),
  '00000000-0000-0000-0000-00000001720a/exports.build/waiting/0/{"exportId": "e1"}/true',
  'Given kind `exports.build` with action `export.run` and an owner of business A, when `platform.enqueue` runs for A with that kind, then one `waiting` row with 0 tries and `run_at` now is saved'
);

select pg_temp.clear();
select pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
  $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build',
      '{"exportId": "e1"}', now() + interval '1 hour')::text$$);
select is(
  array[pg_temp.owner($$select string_agg((run_at = now() + interval '1 hour')::text, ',') from platform.queue$$),
        pg_temp.claim(10)::text],
  array['true', '{}'],
  'Given a `run_at` in the future, when `platform.enqueue` runs, then the row keeps that `run_at` and `platform.claim_queue` does not answer it before then'
);

select pg_temp.clear();
create temp table seeded as
  select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 3, 0, interval '0') as newest,
         pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 0, interval '0') as oldest,
         pg_temp.seed('00000000-0000-0000-0000-00000001720b', 2, 0, interval '0') as middle;
create temp table first_claim as select pg_temp.claim(2) as ids;
select is(
  array[(select ids::text from first_claim),
        pg_temp.owner($$select string_agg(concat_ws('/', tries, (run_at = now() + interval '10 minutes')::text),
                        ',' order by created_at) from platform.queue$$)],
  array[(select array[oldest, middle]::text from seeded),
        '1/true,1/true,0/false'],
  'Given due waiting rows, when `platform.claim_queue` runs, then it answers them oldest `run_at` first, up to `max`, adds one try and moves `run_at` 10 minutes ahead'
);

select is(
  pg_temp.claim(10)::text,
  (select array[newest]::text from seeded),
  'Given a row claimed a moment ago, when `platform.claim_queue` runs again, then that row is not answered'
);

select pg_temp.clear();
create temp table one (id uuid);
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 0, interval '0');
select pg_temp.claim(10);
select pg_temp.api(format('select platform.queue_done(%L)::text', (select id from one)));
select pg_temp.owner($$update platform.queue set run_at = now() - interval '1 minute' returning 'updated'$$);
select is(
  array[pg_temp.owner($$select string_agg(state || '/' || (done_at is not null)::text, ',') from platform.queue$$),
        pg_temp.claim(10)::text],
  array['done/true', '{}'],
  'Given a claimed row, when `platform.queue_done` runs, then the row is `done` with `done_at` set and is never claimed again'
);

select pg_temp.clear();
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 3, interval '1 hour');
select is(
  array[pg_temp.api(format('select platform.queue_failed(%L, %L)', (select id from one), 'Error: mail down')),
        pg_temp.owner($$select string_agg(concat_ws('/', state, last_error,
                          (run_at = now() + interval '2 minutes')::text), ',') from platform.queue$$)],
  array['waiting', 'waiting/Error: mail down/true'],
  'Given a claimed row with 3 tries, when `platform.queue_failed` runs, then the error is saved, it answers `waiting` and `run_at` is 2 minutes ahead'
);

select pg_temp.clear();
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 5, interval '1 hour');
create temp table parked_answer as
  select pg_temp.api(format('select platform.queue_failed(%L, %L)', (select id from one), 'Error: mail down')) as state;
select pg_temp.owner($$update platform.queue set run_at = now() - interval '1 minute' returning 'updated'$$);
select is(
  array[(select state from parked_answer),
        pg_temp.owner('select string_agg(state, '','') from platform.queue'),
        pg_temp.claim(10)::text],
  array['parked', 'parked', '{}'],
  'Given a claimed row with 5 tries, when `platform.queue_failed` runs, then it answers `parked` and the row is never claimed again'
);

select pg_temp.clear();
-- Row 1 crashed the worker on its 5th claim, so its lease ran out; row 2 has 4 tries.
create temp table leased as
  select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 5, interval '0') as fifth,
         pg_temp.seed('00000000-0000-0000-0000-00000001720a', 2, 4, interval '0') as fourth;
create temp table lease_claim as
  select pg_temp.api($$select string_agg(state || '/' || tries, ',') from platform.claim_queue(10)$$) as answer;
select is(
  array[(select answer from lease_claim),
        pg_temp.owner($$select string_agg(concat_ws('/', state, tries, (last_error is not null)::text),
                        ',' order by created_at) from platform.queue$$),
        pg_temp.api($$select count(*)::text from platform.claim_queue(10)$$)],
  array['parked/5,waiting/5', 'parked/5/true,waiting/5/false', '0'],
  'Given a waiting row with 5 tries whose lease ran out, when `platform.claim_queue` runs, then the row is `parked` with an error, answered once as `parked` and never claimed again'
);

select pg_temp.clear();
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 2, interval '1 hour');
select pg_temp.owner($$update platform.queue set state = 'done', done_at = now() returning 'updated'$$);
select is(
  array[coalesce(pg_temp.api(format('select platform.queue_failed(%L, %L)', (select id from one), 'late')), 'null'),
        pg_temp.owner($$select string_agg(concat_ws('/', state, coalesce(last_error, 'none')), ',') from platform.queue$$)],
  array['null', 'done/none'],
  'Given a row already `done`, when a late `platform.queue_failed` runs, then it answers null and the row stays `done`'
);

select pg_temp.clear();
delete from one;
insert into one select pg_temp.seed('00000000-0000-0000-0000-00000001720a', 1, 5, interval '1 hour');
select pg_temp.owner($$update platform.queue set state = 'parked' returning 'updated'$$);
select pg_temp.api(format('select platform.queue_done(%L)::text', (select id from one)));
select is(
  pg_temp.owner($$select string_agg(concat_ws('/', state, (done_at is null)::text), ',') from platform.queue$$),
  'parked/true',
  'Given a `parked` row, when `platform.queue_done` runs, then the row stays `parked`'
);

select pg_temp.clear();
-- A refusal answers a SQLSTATE (5 characters); a saved row would answer its id.
select is(
  array[pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
          format($$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build',
            %L)::text$$, json_build_object('note', repeat('x', 2000))::text)) ~ '^[0-9A-Z]{5}$',
        pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
          $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'Exports.Build', '{}')::text$$) = '42501',
        pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
          $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports build', '{}')::text$$) = '42501',
        -- A bad name has no queue_kinds row, so enqueue refuses it first; the table's own CHECK
        -- still guards a direct insert.
        pg_temp.owner($$insert into platform.queue (business_id, kind, payload)
          values ('00000000-0000-0000-0000-00000001720a', 'Exports.Build', '{}')$$) = 'error 23514',
        pg_temp.owner('select count(*)::text from platform.queue') = '0'],
  array[true, true, true, true, true],
  'Given a payload over 1 KB or a kind with capitals or spaces, when `platform.enqueue` runs, then it is refused, and a direct insert of a bad kind fails the kind CHECK'
);

select is(
  array[pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000172a1', 'select count(*)::text from platform.queue'),
        pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000172a1',
          $$insert into platform.queue (business_id, kind, payload)
            values ('00000000-0000-0000-0000-00000001720a', 'exports.build', '{}')$$),
        pg_temp.as_role('authenticated', '00000000-0000-0000-0000-0000000172a1',
          $$update platform.queue set state = 'done'$$),
        pg_temp.api('select count(*)::text from platform.queue'),
        pg_temp.api($$insert into platform.queue (business_id, kind, payload)
            values ('00000000-0000-0000-0000-00000001720a', 'exports.build', '{}')$$),
        pg_temp.api($$update platform.queue set state = 'done'$$)],
  array_fill('42501'::text, array[6]),
  'Given `platform.queue`, when `authenticated` or `jovi_api` selects, inserts or updates directly, then it is refused'
);

select pg_temp.clear();
select is(
  array[pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172d1',
          $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build',
            '{"exportId": "e1"}')::text$$),
        pg_temp.owner('select count(*)::text from platform.queue')],
  array['42501', '0'],
  'Given kind `exports.build` with action `export.run` and an active tech of business A whose role does not hold it, when `platform.enqueue` runs for A with that kind, then it is refused with 42501 and no row is saved'
);

select is(
  array[pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
          $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'reports.unknown', '{}')::text$$),
        pg_temp.owner('select count(*)::text from platform.queue')],
  array['42501', '0'],
  'Given a kind with no row in `platform.queue_kinds`, when `platform.enqueue` runs with it, then it is refused with 42501 and no row is saved'
);

select is(
  to_regprocedure('platform.enqueue(uuid,text,text,jsonb,timestamp with time zone)')::text,
  null,
  'Given the migration ran, when the 5-argument `platform.enqueue(uuid, text, text, jsonb, timestamptz)` is looked up, then it does not exist'
);

-- Permissions -----------------------------------------------------------------------------------

select is(
  pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172a1',
    $$select platform.enqueue('00000000-0000-0000-0000-00000001720b', 'exports.build', '{}')::text$$),
  '42501',
  'Given a caller who is not a member of business B, when `platform.enqueue` runs for B, then it is refused with 42501'
);

select is(
  pg_temp.as_role('jovi_api', '00000000-0000-0000-0000-0000000172c1',
    $$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build', '{}')::text$$),
  '42501',
  'Given a member whose membership is disabled, when `platform.enqueue` runs for that business, then it is refused with 42501'
);

select is(
  (select array_agg(pg_temp.as_role(r, '00000000-0000-0000-0000-0000000172a1', stmt) order by r, stmt)
     from (values ('anon'), ('authenticated')) roles(r)
    cross join (values ($$select platform.enqueue('00000000-0000-0000-0000-00000001720a', 'exports.build', '{}')::text$$),
                       ('select count(*)::text from platform.claim_queue(5)'),
                       ('select platform.queue_done(gen_random_uuid())::text'),
                       ('select platform.queue_failed(gen_random_uuid(), ''x'')::text')) calls(stmt)),
  array_fill('42501'::text, array[8]),
  'Given `anon` or `authenticated`, when they call `platform.enqueue`, `claim_queue`, `queue_done` or `queue_failed`, then it is refused'
);

select * from finish();
rollback;
