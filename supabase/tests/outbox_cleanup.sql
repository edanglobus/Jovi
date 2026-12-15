-- B188 acceptance: nightly outbox and queue cleanup in pg_cron.
-- Spec: agent-os/specs/2026-12-15-1150-outbox-cleanup
-- The cron job runs the cleanup as the database owner, with no caller. The warning lines are in
-- apps/api/src/platform/outbox.db.test.ts (pgTAP can't see warnings).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixtures, written as the database owner: businesses A and B, each with outbox rows delivered
-- and queue rows done 8 days ago and 6 days ago; old waiting, failed and parked rows in A.
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000001880a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000001880b', 'Bob Locks', 'America/Chicago');
insert into platform.outbox (id, business_id, name, payload, occurred_at, created_at, state, delivered_at) values
  ('00000000-0000-0000-0000-0000000188e1', '00000000-0000-0000-0000-00000001880a', 'JobCreated', '{"jobId": 1}',
   now() - interval '8 days', now() - interval '8 days', 'delivered', now() - interval '8 days'),
  ('00000000-0000-0000-0000-0000000188e2', '00000000-0000-0000-0000-00000001880a', 'JobCreated', '{"jobId": 2}',
   now() - interval '6 days', now() - interval '6 days', 'delivered', now() - interval '6 days'),
  ('00000000-0000-0000-0000-0000000188e3', '00000000-0000-0000-0000-00000001880b', 'JobCreated', '{"jobId": 3}',
   now() - interval '8 days', now() - interval '8 days', 'delivered', now() - interval '8 days'),
  ('00000000-0000-0000-0000-0000000188e4', '00000000-0000-0000-0000-00000001880b', 'JobCreated', '{"jobId": 4}',
   now() - interval '6 days', now() - interval '6 days', 'delivered', now() - interval '6 days'),
  ('00000000-0000-0000-0000-0000000188e5', '00000000-0000-0000-0000-00000001880a', 'JobCreated', '{"jobId": 5}',
   now() - interval '30 days', now() - interval '30 days', 'waiting', null),
  ('00000000-0000-0000-0000-0000000188e6', '00000000-0000-0000-0000-00000001880a', 'JobCreated', '{"jobId": 6}',
   now() - interval '30 days', now() - interval '30 days', 'failed', null),
  ('00000000-0000-0000-0000-0000000188e7', '00000000-0000-0000-0000-00000001880b', 'JobCreated', '{"jobId": 7}',
   now() - interval '30 days', now() - interval '30 days', 'failed', null);
insert into platform.queue (id, business_id, kind, payload, created_at, state, done_at) values
  ('00000000-0000-0000-0000-0000000188f1', '00000000-0000-0000-0000-00000001880a', 'exports.build', '{"exportId": 1}',
   now() - interval '8 days', 'done', now() - interval '8 days'),
  ('00000000-0000-0000-0000-0000000188f2', '00000000-0000-0000-0000-00000001880a', 'exports.build', '{"exportId": 2}',
   now() - interval '6 days', 'done', now() - interval '6 days'),
  ('00000000-0000-0000-0000-0000000188f3', '00000000-0000-0000-0000-00000001880b', 'exports.build', '{"exportId": 3}',
   now() - interval '8 days', 'done', now() - interval '8 days'),
  ('00000000-0000-0000-0000-0000000188f4', '00000000-0000-0000-0000-00000001880b', 'exports.build', '{"exportId": 4}',
   now() - interval '6 days', 'done', now() - interval '6 days'),
  ('00000000-0000-0000-0000-0000000188f5', '00000000-0000-0000-0000-00000001880a', 'exports.build', '{"exportId": 5}',
   now() - interval '30 days', 'waiting', null),
  ('00000000-0000-0000-0000-0000000188f6', '00000000-0000-0000-0000-00000001880a', 'exports.build', '{"exportId": 6}',
   now() - interval '30 days', 'parked', null);

-- Runs the cleanup as the owner. Null while the function is missing, so each line fails alone.
create function pg_temp.cleanup() returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select platform.clean_outbox_and_queue()' into answer;
  return answer;
exception when undefined_function then
  return null;
end
$$;

-- Ids of this file's rows still in a table, in order.
create function pg_temp.outbox_ids() returns text language sql as $$
  select string_agg(right(id::text, 2), ',' order by id) from platform.outbox
   where business_id in ('00000000-0000-0000-0000-00000001880a', '00000000-0000-0000-0000-00000001880b')
$$;
create function pg_temp.queue_ids() returns text language sql as $$
  select string_agg(right(id::text, 2), ',' order by id) from platform.queue
   where business_id in ('00000000-0000-0000-0000-00000001880a', '00000000-0000-0000-0000-00000001880b')
$$;

-- Runs the cleanup as a role; answers the SQLSTATE it fails with, 'missing' when the function is
-- not there yet, 'ok' when it runs.
create function pg_temp.state_as(r text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000188a1', 'role', r)::text, true);
  execute format('set local role %I', r);
  execute 'select platform.clean_outbox_and_queue()';
  reset role;
  return 'ok';
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- Cleanup ------------------------------------------------------------------------------------------

-- Each run is its own statement: a query can't see deletes made by a function it calls.
create temp table runs (name text primary key, answer jsonb);
insert into runs select 'first', pg_temp.cleanup();

select is(
  array[(select answer ->> 'deleted_events' from runs where name = 'first'),
        (select string_agg(right(id::text, 2), ',' order by id) from platform.outbox
          where id in ('00000000-0000-0000-0000-0000000188e1', '00000000-0000-0000-0000-0000000188e2',
                       '00000000-0000-0000-0000-0000000188e3', '00000000-0000-0000-0000-0000000188e4'))],
  array['2', 'e2,e4'],
  'Given outbox rows of business A and B delivered 8 days ago and 6 days ago, when platform.clean_outbox_and_queue() runs, then the 8-day rows are gone, the 6-day rows stay, and it answers deleted_events 2'
);

select is(
  array[(select answer ->> 'deleted_queue_items' from runs where name = 'first'),
        (select string_agg(right(id::text, 2), ',' order by id) from platform.queue
          where id in ('00000000-0000-0000-0000-0000000188f1', '00000000-0000-0000-0000-0000000188f2',
                       '00000000-0000-0000-0000-0000000188f3', '00000000-0000-0000-0000-0000000188f4'))],
  array['2', 'f2,f4'],
  'Given queue rows of business A and B done 8 days ago and 6 days ago, when the cleanup runs, then the 8-day rows are gone, the 6-day rows stay, and it answers deleted_queue_items 2'
);

-- The kept-row lines also need the first run to have happened (the 8-day rows gone), so a
-- missing function fails them instead of passing on untouched fixtures.
select ok(
  (select answer from runs where name = 'first') is not null
    and exists (select 1 from platform.outbox where id = '00000000-0000-0000-0000-0000000188e5'),
  'Given an outbox row waiting created 30 days ago, when the cleanup runs, then it stays'
);

select ok(
  (select answer from runs where name = 'first') is not null
    and exists (select 1 from platform.queue where id = '00000000-0000-0000-0000-0000000188f5'),
  'Given a queue row waiting created 30 days ago, when the cleanup runs, then it stays'
);

select ok(
  (select answer from runs where name = 'first') is not null
    and exists (select 1 from platform.outbox where id = '00000000-0000-0000-0000-0000000188e6'),
  'Given an outbox row failed created 30 days ago, when the cleanup runs, then it stays'
);

select ok(
  (select answer from runs where name = 'first') is not null
    and exists (select 1 from platform.queue where id = '00000000-0000-0000-0000-0000000188f6'),
  'Given a queue row parked created 30 days ago, when the cleanup runs, then it stays'
);

insert into runs select 'second', pg_temp.cleanup();

select is(
  array[(select answer ->> 'deleted_events' from runs where name = 'second'),
        (select answer ->> 'deleted_queue_items' from runs where name = 'second'),
        (select answer ->> 'failed_events' from runs where name = 'second'),
        (select answer ->> 'parked_queue_items' from runs where name = 'second'),
        pg_temp.outbox_ids(),
        pg_temp.queue_ids()],
  array['0', '0', '2', '1', 'e2,e4,e5,e6,e7', 'f2,f4,f5,f6'],
  'Given the cleanup just ran, when it runs again, then it deletes nothing, answers deleted_events 0 and deleted_queue_items 0 with the same failed_events 2 and parked_queue_items 1, and does not fail'
);

-- Report -------------------------------------------------------------------------------------------

select is(
  array[(select answer ->> 'failed_events' from runs where name = 'first'),
        (select answer ->> 'parked_queue_items' from runs where name = 'first')],
  array['2', '1'],
  'Given 2 failed outbox rows and 1 parked queue row, when the cleanup runs, then it answers failed_events 2 and parked_queue_items 1'
);

delete from platform.outbox where state = 'failed';
delete from platform.queue where state = 'parked';
insert into runs select 'none_stuck', pg_temp.cleanup();

select is(
  array[(select answer ->> 'failed_events' from runs where name = 'none_stuck'),
        (select answer ->> 'parked_queue_items' from runs where name = 'none_stuck')],
  array['0', '0'],
  'Given no failed or parked rows, when the cleanup runs, then it answers failed_events 0 and parked_queue_items 0'
);

-- Job ----------------------------------------------------------------------------------------------

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'clean-outbox-and-queue'$$,
  $$values ('clean-outbox-and-queue', '41 3 * * *', 'select platform.clean_outbox_and_queue()')$$,
  'Given the migrations ran, when cron.job is read, then exactly one job clean-outbox-and-queue runs select platform.clean_outbox_and_queue() on schedule 41 3 * * *'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  (select string_agg(pg_temp.state_as(r), ',' order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r),
  '42501,42501,42501,42501',
  'Given a signed-in user, anon, service_role or the API role jovi_api, when they run platform.clean_outbox_and_queue(), then it is refused (42501)'
);

select * from finish();
rollback;
