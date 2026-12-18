-- B221 acceptance: failed outbox rows and parked queue items, retention and re-run.
-- Spec: agent-os/specs/2026-12-15-2330-failed-outbox-retention
-- All run as the database owner (the cron job and ops have no app caller).
-- "Last try" is next_try_at for an outbox row and run_at for a queue row.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000022100a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000022100b', 'Bob Locks', 'America/Chicago');

-- Outbox: c1/c2 failed 31 days (A, B), c3/c4 failed 29 days (A, B), c5 waiting 60 days,
-- d1 failed 10 attempts 20 days with an error (A), d2 delivered, d3 waiting, d4 failed (B).
insert into platform.outbox (id, business_id, name, payload, occurred_at, created_at, state, attempts, next_try_at, last_error) values
  ('00000000-0000-0000-0000-0000002210c1', '00000000-0000-0000-0000-00000022100a', 'JobCreated', '{"jobId": 1}', now() - interval '40 days', now() - interval '40 days', 'failed', 10, now() - interval '31 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210c2', '00000000-0000-0000-0000-00000022100b', 'JobCreated', '{"jobId": 2}', now() - interval '40 days', now() - interval '40 days', 'failed', 10, now() - interval '31 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210c3', '00000000-0000-0000-0000-00000022100a', 'JobCreated', '{"jobId": 3}', now() - interval '40 days', now() - interval '40 days', 'failed', 10, now() - interval '29 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210c4', '00000000-0000-0000-0000-00000022100b', 'JobCreated', '{"jobId": 4}', now() - interval '40 days', now() - interval '40 days', 'failed', 10, now() - interval '29 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210c5', '00000000-0000-0000-0000-00000022100a', 'JobCreated', '{"jobId": 5}', now() - interval '60 days', now() - interval '60 days', 'waiting', 0, now() - interval '60 days', null);

-- Queue: e1/e2 parked 31 days, e3/e4 parked 29 days, e5 waiting 60 days,
-- f1 parked 5 tries 20 days with an error (A), f2 done, f3 waiting, f4 parked (B).
insert into platform.queue (id, business_id, kind, payload, created_at, state, tries, run_at, last_error) values
  ('00000000-0000-0000-0000-0000002210e1', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 1}', now() - interval '40 days', 'parked', 5, now() - interval '31 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210e2', '00000000-0000-0000-0000-00000022100b', 'exports.build', '{"exportId": 2}', now() - interval '40 days', 'parked', 5, now() - interval '31 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210e3', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 3}', now() - interval '40 days', 'parked', 5, now() - interval '29 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210e4', '00000000-0000-0000-0000-00000022100b', 'exports.build', '{"exportId": 4}', now() - interval '40 days', 'parked', 5, now() - interval '29 days', 'boom'),
  ('00000000-0000-0000-0000-0000002210e5', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 5}', now() - interval '60 days', 'waiting', 0, now() - interval '60 days', null);

-- Queue: b1 done 8 days, b2 dropped 8 days, b3 done 6 days, b4 dropped 6 days (B188, B225).
insert into platform.queue (id, business_id, kind, payload, created_at, state, done_at, last_error) values
  ('00000000-0000-0000-0000-0000002210b1', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 6}', now() - interval '9 days', 'done', now() - interval '8 days', null),
  ('00000000-0000-0000-0000-0000002210b2', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 7}', now() - interval '9 days', 'dropped', now() - interval '8 days', 'gone'),
  ('00000000-0000-0000-0000-0000002210b3', '00000000-0000-0000-0000-00000022100b', 'exports.build', '{"exportId": 8}', now() - interval '9 days', 'done', now() - interval '6 days', null),
  ('00000000-0000-0000-0000-0000002210b4', '00000000-0000-0000-0000-00000022100b', 'exports.build', '{"exportId": 9}', now() - interval '9 days', 'dropped', now() - interval '6 days', 'gone');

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
    json_build_object('sub', '00000000-0000-0000-0000-0000002210a1', 'role', r)::text, true);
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

create function pg_temp.ids(t text, pattern text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute format('select string_agg(right(id::text, 2), '','' order by id) from platform.%I where right(id::text, 2) ~ %L', t, pattern)
    into answer;
  return answer;
end
$$;

-- Retention ----------------------------------------------------------------------------------------

create temp table runs (name text primary key, answer jsonb);
insert into runs select 'first', pg_temp.owner_call('select platform.clean_outbox_and_queue()')::jsonb;

select is(
  array[(select answer ->> 'deleted_failed_events' from runs where name = 'first'),
        pg_temp.ids('outbox', '^c[1-4]$')],
  array['2', 'c3,c4'],
  'Given failed outbox rows of business A and B whose last try was 31 days ago and 29 days ago, when platform.clean_outbox_and_queue() runs, then the 31-day rows are gone, the 29-day rows stay, and it answers deleted_failed_events 2'
);

select is(
  array[(select answer ->> 'deleted_parked_queue_items' from runs where name = 'first'),
        pg_temp.ids('queue', '^e[1-4]$')],
  array['2', 'e3,e4'],
  'Given parked queue rows of business A and B whose last try was 31 days ago and 29 days ago, when the cleanup runs, then the 31-day rows are gone, the 29-day rows stay, and it answers deleted_parked_queue_items 2'
);


select is(
  array[(select answer ->> 'failed_events' from runs where name = 'first'),
        (select answer ->> 'parked_queue_items' from runs where name = 'first')],
  array['2', '2'],
  'Given those rows, when the cleanup runs, then it answers failed_events 2 and parked_queue_items 2 (only the rows that stay)'
);

select is(
  pg_temp.ids('queue', '^b[1-4]$'),
  'b3,b4',
  'Given done and dropped queue rows finished 8 days ago and 6 days ago, when the cleanup runs, then the 8-day rows are gone and the 6-day rows stay (B188, B225 kept)'
);

select ok(
  (select answer from runs where name = 'first') is not null
    and exists (select 1 from platform.outbox where id = '00000000-0000-0000-0000-0000002210c5' and state = 'waiting')
    and exists (select 1 from platform.queue where id = '00000000-0000-0000-0000-0000002210e5' and state = 'waiting'),
  'Given a waiting outbox row and a waiting queue row whose last try was 60 days ago, when the cleanup runs, then they stay'
);

insert into runs select 'second', pg_temp.owner_call('select platform.clean_outbox_and_queue()')::jsonb;

select is(
  array[(select answer ->> 'deleted_failed_events' from runs where name = 'second'),
        (select answer ->> 'deleted_parked_queue_items' from runs where name = 'second')],
  array['0', '0'],
  'Given the cleanup just ran, when it runs again, then it answers deleted_failed_events 0 and deleted_parked_queue_items 0 and does not fail'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'clean-outbox-and-queue'$$,
  $$values ('clean-outbox-and-queue', '41 3 * * *', 'select platform.clean_outbox_and_queue()')$$,
  'Given the migrations ran, when cron.job is read, then there is still exactly one job clean-outbox-and-queue with command select platform.clean_outbox_and_queue() on schedule 41 3 * * *'
);


-- Rows for the re-run lines, added after the retention lines so their counts stay 2 and 2.
insert into platform.outbox (id, business_id, name, payload, occurred_at, created_at, state, attempts, next_try_at, last_error) values
  ('00000000-0000-0000-0000-0000002210d1', '00000000-0000-0000-0000-00000022100a', 'JobCreated', '{"jobId": 6}', now() - interval '25 days', now() - interval '25 days', 'failed', 10, now() - interval '20 days', 'timeout'),
  ('00000000-0000-0000-0000-0000002210d4', '00000000-0000-0000-0000-00000022100b', 'JobCreated', '{"jobId": 9}', now() - interval '25 days', now() - interval '25 days', 'failed', 10, now() - interval '20 days', 'timeout');
insert into platform.outbox (id, business_id, name, payload, occurred_at, created_at, state, delivered_at) values
  ('00000000-0000-0000-0000-0000002210d2', '00000000-0000-0000-0000-00000022100a', 'JobCreated', '{"jobId": 7}', now() - interval '1 day', now() - interval '1 day', 'delivered', now() - interval '1 day');
insert into platform.outbox (id, business_id, name, payload, occurred_at, created_at, state, next_try_at) values
  ('00000000-0000-0000-0000-0000002210d3', '00000000-0000-0000-0000-00000022100a', 'JobCreated', '{"jobId": 8}', now() - interval '1 day', now() - interval '1 day', 'waiting', now() + interval '1 hour');
insert into platform.queue (id, business_id, kind, payload, created_at, state, tries, run_at, last_error) values
  ('00000000-0000-0000-0000-0000002210f1', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 6}', now() - interval '25 days', 'parked', 5, now() - interval '20 days', 'timeout'),
  ('00000000-0000-0000-0000-0000002210f4', '00000000-0000-0000-0000-00000022100b', 'exports.build', '{"exportId": 9}', now() - interval '25 days', 'parked', 5, now() - interval '20 days', 'timeout');
insert into platform.queue (id, business_id, kind, payload, created_at, state, done_at) values
  ('00000000-0000-0000-0000-0000002210f2', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 7}', now() - interval '1 day', 'done', now() - interval '1 day');
insert into platform.queue (id, business_id, kind, payload, created_at, state, run_at) values
  ('00000000-0000-0000-0000-0000002210f3', '00000000-0000-0000-0000-00000022100a', 'exports.build', '{"exportId": 8}', now() - interval '1 day', 'waiting', now() + interval '1 hour');
-- Re-run an outbox event ---------------------------------------------------------------------------

create temp table before_rows (name text primary key, row_json jsonb);
insert into before_rows
  select right(id::text, 2), to_jsonb(o) from platform.outbox o
   where id in ('00000000-0000-0000-0000-0000002210d2', '00000000-0000-0000-0000-0000002210d3');

insert into runs select 'rerun_event', to_jsonb(pg_temp.owner_call($$select platform.rerun_event('00000000-0000-0000-0000-0000002210d1')$$));

select ok(
  (select answer #>> '{}' from runs where name = 'rerun_event') = 'true'
    and exists (select 1 from platform.outbox
                 where id = '00000000-0000-0000-0000-0000002210d1' and state = 'waiting'
                   and attempts = 0 and next_try_at <= now() and last_error = 'timeout'),
  'Given a failed outbox row with 10 attempts, a last error and a last try 20 days ago, when platform.rerun_event(id) runs, then it answers true and the row is waiting with 0 attempts, next_try_at not after now and the same last error'
);

select ok(
  exists (select 1 from platform.claim_events(10) where id = '00000000-0000-0000-0000-0000002210d1'),
  'Given that re-run row, when platform.claim_events(10) runs, then it hands the row out'
);

insert into runs select 'rerun_event_bad',
  to_jsonb(pg_temp.owner_call($$select platform.rerun_event('00000000-0000-0000-0000-0000002210d2')$$) || ','
        || pg_temp.owner_call($$select platform.rerun_event('00000000-0000-0000-0000-0000002210d3')$$));

select ok(
  (select answer #>> '{}' from runs where name = 'rerun_event_bad') = 'false,false'
    and (select row_json from before_rows where name = 'd2') =
        (select to_jsonb(o) from platform.outbox o where id = '00000000-0000-0000-0000-0000002210d2')
    and (select row_json from before_rows where name = 'd3') =
        (select to_jsonb(o) from platform.outbox o where id = '00000000-0000-0000-0000-0000002210d3'),
  'Given a delivered outbox row and a waiting outbox row, when platform.rerun_event runs for each, then it answers false and neither row changes'
);

select is(
  pg_temp.owner_call($$select platform.rerun_event('00000000-0000-0000-0000-0000002210ff')$$),
  'false',
  'Given an id with no outbox row, when platform.rerun_event runs, then it answers false'
);

-- Re-run a queue item ------------------------------------------------------------------------------

insert into before_rows
  select 'q' || right(id::text, 2), to_jsonb(q) from platform.queue q
   where id in ('00000000-0000-0000-0000-0000002210f2', '00000000-0000-0000-0000-0000002210f3');

insert into runs select 'rerun_queue', to_jsonb(pg_temp.owner_call($$select platform.rerun_queue_item('00000000-0000-0000-0000-0000002210f1')$$));

select ok(
  (select answer #>> '{}' from runs where name = 'rerun_queue') = 'true'
    and exists (select 1 from platform.queue
                 where id = '00000000-0000-0000-0000-0000002210f1' and state = 'waiting'
                   and tries = 0 and run_at <= now() and last_error = 'timeout'),
  'Given a parked queue row with 5 tries, a last error and a last try 20 days ago, when platform.rerun_queue_item(id) runs, then it answers true and the row is waiting with 0 tries, run_at not after now and the same last error'
);

select ok(
  exists (select 1 from platform.claim_queue(10)
           where id = '00000000-0000-0000-0000-0000002210f1' and state = 'waiting' and tries = 1),
  'Given that re-run row, when platform.claim_queue(10) runs, then it hands the row out as waiting with 1 try (not parked again)'
);

insert into runs select 'rerun_queue_bad',
  to_jsonb(pg_temp.owner_call($$select platform.rerun_queue_item('00000000-0000-0000-0000-0000002210f2')$$) || ','
        || pg_temp.owner_call($$select platform.rerun_queue_item('00000000-0000-0000-0000-0000002210f3')$$));

select ok(
  (select answer #>> '{}' from runs where name = 'rerun_queue_bad') = 'false,false'
    and (select row_json from before_rows where name = 'qf2') =
        (select to_jsonb(q) from platform.queue q where id = '00000000-0000-0000-0000-0000002210f2')
    and (select row_json from before_rows where name = 'qf3') =
        (select to_jsonb(q) from platform.queue q where id = '00000000-0000-0000-0000-0000002210f3'),
  'Given a done queue row and a waiting queue row, when platform.rerun_queue_item runs for each, then it answers false and neither row changes'
);

select is(
  pg_temp.owner_call($$select platform.rerun_queue_item('00000000-0000-0000-0000-0000002210ff')$$),
  'false',
  'Given an id with no queue row, when platform.rerun_queue_item runs, then it answers false'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  (select string_agg(pg_temp.state_as(r, $$select platform.rerun_event('00000000-0000-0000-0000-0000002210d4')$$), ',' order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r),
  '42501,42501,42501,42501',
  'Given a signed-in user (owner or tech of the business), anon, service_role or the API role jovi_api, when they run platform.rerun_event, then it is refused (42501)'
);

select is(
  (select string_agg(pg_temp.state_as(r, $$select platform.rerun_queue_item('00000000-0000-0000-0000-0000002210f4')$$), ',' order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r),
  '42501,42501,42501,42501',
  'Given a signed-in user (owner or tech of the business), anon, service_role or the API role jovi_api, when they run platform.rerun_queue_item, then it is refused (42501)'
);

-- d4 (B, failed) and f4 (B, parked) were not re-run above: ops re-runs only A's d1 and f1.
select ok(
  (select answer #>> '{}' from runs where name = 'rerun_event') = 'true'
    and (select answer #>> '{}' from runs where name = 'rerun_queue') = 'true'
    and exists (select 1 from platform.outbox where id = '00000000-0000-0000-0000-0000002210d4' and state = 'failed')
    and exists (select 1 from platform.queue where id = '00000000-0000-0000-0000-0000002210f4' and state = 'parked'),
  'Given a failed outbox row and a parked queue row in business A and the same in business B, when ops re-runs A''s two rows, then B''s rows stay failed and parked'
);

select * from finish();
rollback;
