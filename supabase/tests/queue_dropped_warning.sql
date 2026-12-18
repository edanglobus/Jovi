-- B248 acceptance: dropped queue items in the nightly cleanup answer.
-- Spec: agent-os/specs/2026-12-18-2230-queue-dropped-warning
-- All run as the database owner (the cron job has no app caller). The warning lines are in
-- apps/api/src/platform/outbox.db.test.ts (pgTAP can't see warnings).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000024800a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000024800b', 'Bob Locks', 'America/Chicago');

-- Runs a statement as the owner; answers its result as text, 'missing' while the function is not there.
create function pg_temp.owner_call(stmt text) returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute stmt into answer;
  return answer;
exception when undefined_function then
  return 'missing';
end
$$;

-- Runs a statement as a role; answers the SQLSTATE, 'missing' when the function is not there, 'ok'.
create function pg_temp.state_as(r text, stmt text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000002480a1', 'role', r)::text, true);
  execute format('set local role %I', r);
  execute stmt;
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

-- Each count line starts with an empty queue and outbox, so it does not depend on another line.
create function pg_temp.clear() returns void language sql as $$
  delete from platform.queue;
  delete from platform.outbox;
$$;

create function pg_temp.ids(pattern text) returns text language plpgsql as $$
declare
  answer text;
begin
  select string_agg(right(id::text, 2), ',' order by id) from platform.queue
   where right(id::text, 2) ~ pattern
    into answer;
  return answer;
end
$$;

create temp table runs (name text primary key, answer jsonb);

-- Count --------------------------------------------------------------------------------------------

select pg_temp.clear();
-- a1/b1 dropped 8 days ago (A, B), a2/b2 dropped 6 days ago (A, B).
insert into platform.queue (id, business_id, kind, payload, created_at, state, done_at, last_error) values
  ('00000000-0000-0000-0000-0000002480a1', '00000000-0000-0000-0000-00000024800a', 'exports.build', '{"exportId": 1}', now() - interval '9 days', 'dropped', now() - interval '8 days', 'gone'),
  ('00000000-0000-0000-0000-0000002480b1', '00000000-0000-0000-0000-00000024800b', 'exports.build', '{"exportId": 2}', now() - interval '9 days', 'dropped', now() - interval '8 days', 'gone'),
  ('00000000-0000-0000-0000-0000002480a2', '00000000-0000-0000-0000-00000024800a', 'exports.build', '{"exportId": 3}', now() - interval '9 days', 'dropped', now() - interval '6 days', 'gone'),
  ('00000000-0000-0000-0000-0000002480b2', '00000000-0000-0000-0000-00000024800b', 'exports.build', '{"exportId": 4}', now() - interval '9 days', 'dropped', now() - interval '6 days', 'gone');
insert into runs select 'dropped', pg_temp.owner_call('select platform.clean_outbox_and_queue()')::jsonb;

select is(
  array[pg_temp.ids('^[ab][12]$'),
        (select answer ->> 'dropped_queue_items' from runs where name = 'dropped')],
  array['a2,b2', '2'],
  'Given dropped queue rows of business A and B whose done_at was 8 days ago and 6 days ago, when platform.clean_outbox_and_queue() runs, then the 8-day rows are gone, the 6-day rows stay, and it answers dropped_queue_items 2 (only the rows that stay)'
);

select pg_temp.clear();
insert into runs select 'none', pg_temp.owner_call('select platform.clean_outbox_and_queue()')::jsonb;

select is(
  (select answer ->> 'dropped_queue_items' from runs where name = 'none'),
  '0',
  'Given no dropped queue rows, when the cleanup runs, then it answers dropped_queue_items 0'
);

select pg_temp.clear();
insert into platform.queue (id, business_id, kind, payload, state, done_at, last_error) values
  ('00000000-0000-0000-0000-0000002480c1', '00000000-0000-0000-0000-00000024800a', 'exports.build', '{"exportId": 5}', 'waiting', null, null),
  ('00000000-0000-0000-0000-0000002480c2', '00000000-0000-0000-0000-00000024800a', 'exports.build', '{"exportId": 6}', 'done', now(), null),
  ('00000000-0000-0000-0000-0000002480c3', '00000000-0000-0000-0000-00000024800b', 'exports.build', '{"exportId": 7}', 'parked', null, 'boom');
insert into runs select 'others', pg_temp.owner_call('select platform.clean_outbox_and_queue()')::jsonb;

select is(
  (select answer ->> 'dropped_queue_items' from runs where name = 'others'),
  '0',
  'Given waiting, done and parked queue rows and no dropped ones, when the cleanup runs, then dropped_queue_items is 0 (other states are not counted as dropped)'
);

select is(
  (select array_agg(k order by k) from jsonb_object_keys((select answer from runs where name = 'others')) k),
  array['deleted_events', 'deleted_failed_events', 'deleted_parked_queue_items', 'deleted_queue_items',
        'dropped_queue_items', 'failed_events', 'parked_queue_items'],
  'Given the cleanup runs, when its answer is read, then it still has the keys deleted_events, failed_events, deleted_queue_items, parked_queue_items, deleted_failed_events, deleted_parked_queue_items, plus dropped_queue_items'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'clean-outbox-and-queue'$$,
  $$values ('clean-outbox-and-queue', '41 3 * * *', 'select platform.clean_outbox_and_queue()')$$,
  'Given the migrations ran, when cron.job is read, then there is still exactly one job clean-outbox-and-queue with command select platform.clean_outbox_and_queue() on schedule 41 3 * * *'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  (select string_agg(pg_temp.state_as(r, 'select platform.clean_outbox_and_queue()'), ',' order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r),
  '42501,42501,42501,42501',
  'Given a signed-in user (owner or tech of the business), anon, service_role or the API role jovi_api, when they run platform.clean_outbox_and_queue(), then it is refused (42501)'
);

select * from finish();
rollback;
