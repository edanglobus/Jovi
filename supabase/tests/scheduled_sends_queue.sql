-- B201 acceptance "Review request on the queue", "Stuck job alert" and "Permissions" (database
-- side): the close and the move on the way plan queue items; messaging.alert_stuck_job writes the
-- job_stuck notifications; the B127 sweep, its cron job and its index are gone.
-- Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
-- The API moves and closes jobs under the role jovi_api with the caller's claims, and runs
-- messaging.alert_stuck_job with no caller (asSystem). Rows are read as the database owner. The
-- migration's backfill step is run again here (edit_time_reminder.sql precedent): rows planned
-- before this change are written by hand. Every statement that touches a new object goes through
-- pg_temp.answer or pg_temp.run, so one red line does not stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000002010' || s)::uuid
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too).
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- Runs a statement: 'ok', or the SQLSTATE it fails with.
create function pg_temp.run(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- Fixtures, as the database owner. Lock Pros (A): Olive owns it, Mia dispatches (job.assign),
-- Dani is a tech (no job.assign). Bob Locks (B): Bob owns it. Cara Keys (C): Cara owns it, Pat
-- (job_stuck off) and Quinn (in quiet hours) dispatch.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550201010', now()),
  (pg_temp.id('a1'), '+15550201011', now()),
  (pg_temp.id('a3'), '+15550201013', now()),
  (pg_temp.id('b0'), '+15550201020', now()),
  (pg_temp.id('c0'), '+15550201030', now()),
  (pg_temp.id('c1'), '+15550201031', now()),
  (pg_temp.id('c2'), '+15550201032', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550201010', 'Olive Stone'),
  (pg_temp.id('a1'), '+15550201011', 'Dani Rosen'),
  (pg_temp.id('a3'), '+15550201013', 'Mia'),
  (pg_temp.id('b0'), '+15550201020', 'Bob'),
  (pg_temp.id('c0'), '+15550201030', 'Cara'),
  (pg_temp.id('c1'), '+15550201031', 'Pat'),
  (pg_temp.id('c2'), '+15550201032', 'Quinn');
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Lock Pros', '+15125550100', 'America/Chicago', 40),
  (pg_temp.id('0b'), 'Bob Locks', '+15125550200', 'America/Chicago', 35),
  (pg_temp.id('0c'), 'Cara Keys', '+15125550300', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('af'), pg_temp.id('0a'), 'dispatcher', 'Dispatcher'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner'),
  (pg_temp.id('cd'), pg_temp.id('0c'), 'owner', 'Owner'),
  (pg_temp.id('cf'), pg_temp.id('0c'), 'dispatcher', 'Dispatcher');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0c'), pg_temp.id('cd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.id('0a'), pg_temp.id('af'), 'job.assign'
  union all
  select pg_temp.id('0c'), pg_temp.id('cf'), 'job.assign';
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null, true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0a'), pg_temp.id('a3'), pg_temp.id('af'), null, true),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null, true),
  (pg_temp.id('0c'), pg_temp.id('c0'), pg_temp.id('cd'), null, true),
  (pg_temp.id('0c'), pg_temp.id('c1'), pg_temp.id('cf'), null, true),
  (pg_temp.id('0c'), pg_temp.id('c2'), pg_temp.id('cf'), null, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'lockout', 'Lockout', 'key', 30),
  (pg_temp.id('e2'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e3'), pg_temp.id('0c'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15552010001', 'Maria Garcia', '1 Main St', 3, 'maria@example.com'),
  (pg_temp.id('f2'), pg_temp.id('0b'), '+15552010002', 'Ella', '9 Elm St', 1, 'ella@example.com'),
  (pg_temp.id('f3'), pg_temp.id('0c'), '+15552010003', 'Gus', '1 Old Rd', 1, 'gus@example.com');

-- Lock Pros jobs, Dani's for Maria: d1 and d2 arrived (closed below), d3-d6 for the backfill,
-- 51 taken (moved on the way below). 52-57 are set to their status by hand further down, with
-- no event (as before this migration).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  select pg_temp.id(n), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
         pg_temp.id('a0'),
         case when n in ('d1', 'd2') then 'arrived' else 'accepted' end, pg_temp.id('a1')
    from unnest(array['d1', 'd2', 'd3', 'd4', 'd5', 'd6', '51', '52', '53', '54', '55', '56',
                      '57']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  (pg_temp.id('b1'), pg_temp.id('0b'), pg_temp.id('f2'), pg_temp.id('e2'), '9 Elm St',
   pg_temp.id('b0'), 'accepted', pg_temp.id('b0')),
  (pg_temp.id('71'), pg_temp.id('0c'), pg_temp.id('f3'), pg_temp.id('e3'), '1 Old Rd',
   pg_temp.id('c0'), 'accepted', pg_temp.id('c0'));

-- With no trigger (no event, no queue item): 52, 71 and b1 on the way 61 minutes, 53 59 minutes;
-- 54 arrived, 55 done, 56 canceled, all changed 61 minutes ago; 57 on the way 61 minutes, deleted.
set local session_replication_role = replica;
update jobs.jobs
   set status = case when id = pg_temp.id('54') then 'arrived'
                     when id = pg_temp.id('55') then 'done'
                     when id = pg_temp.id('56') then 'canceled'
                     else 'on_the_way' end,
       status_changed_at = now() - case when id = pg_temp.id('53') then interval '59 minutes'
                                        else interval '61 minutes' end,
       deleted_at = case when id = pg_temp.id('57') then now() end
 where id in (pg_temp.id('52'), pg_temp.id('53'), pg_temp.id('54'), pg_temp.id('55'),
              pg_temp.id('56'), pg_temp.id('57'), pg_temp.id('71'), pg_temp.id('b1'));
set local session_replication_role = origin;

-- Pat turned job_stuck off in Cara Keys; Quinn is inside quiet hours there right now.
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.id('0c'), pg_temp.id('c1'), 'job_stuck', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.id('0c'), pg_temp.id('c2'),
   ((now() at time zone 'America/Chicago') - interval '1 hour')::time,
   ((now() at time zone 'America/Chicago') + interval '1 hour')::time);

grant usage on schema extensions to jovi_api, authenticated, anon;

-- Runs as the API for one caller (null: no caller, like asSystem).
create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute 'set local role jovi_api';
end
$$;

-- Money as the API sends it for a $370.00 cash job at 40%.
create function pg_temp.money() returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', 37000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
    'tech_percent', 40, 'tech_share_cents', 14800, 'business_share_cents', 22200,
    'balance_change_cents', -22200)
$$;

-- The queue items of a job (as the database owner), with run_at as an offset from `base`.
create function pg_temp.items(n text, kind text, base timestamptz default now()) returns jsonb
language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'business', q.business_id, 'payload', q.payload, 'state', q.state,
           'requested_by', q.requested_by, 'run_at_after', q.run_at - base)
           order by q.created_at), '[]'::jsonb)
    from platform.queue q
   where q.kind = items.kind and q.payload ->> 'jobId' = pg_temp.id(n)::text
$$;

-- The job's review_requests rows (as the database owner).
create function pg_temp.planned(n text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'closed_at', r.closed_at, 'queued', r.queued_at is not null)), '[]'::jsonb)
    from messaging.review_requests r where r.job_id = pg_temp.id(n)
$$;

-- The job's job_stuck notifications: who got one (as the database owner).
create function pg_temp.stuck_for(n text) returns uuid[] language sql as $$
  select coalesce(array_agg(x.user_id order by x.user_id), '{}')
    from messaging.notifications x
   where x.job_id = pg_temp.id(n) and x.category = 'job_stuck'
$$;

-- The job's NotificationSaved outbox rows for job_stuck: whom they push to.
create function pg_temp.pushed_for(n text) returns uuid[] language sql as $$
  select coalesce(array_agg((o.payload ->> 'userId')::uuid order by o.payload ->> 'userId'), '{}')
    from platform.outbox o
   where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.id(n)::text
     and o.payload ->> 'category' = 'job_stuck'
$$;

-- messaging.alert_stuck_job for (business, job), as the API with no caller (the queue worker).
create function pg_temp.alert(business text, n text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform pg_temp.as_api(null);
  result := pg_temp.answer(format('select messaging.alert_stuck_job(%L, %L)',
                                  pg_temp.id(business), pg_temp.id(n)));
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
end
$$;

-- The migration's backfill step, run again as the database owner: 'ok' or its SQLSTATE.
create function pg_temp.backfill() returns text language plpgsql as $$
begin
  reset role;
  return pg_temp.run('select messaging.backfill_review_request_queue()');
end
$$;

-- Review request on the queue

select pg_temp.as_api(pg_temp.id('a1'));
create temp table r1_close on commit drop as
  select jobs.close_job(pg_temp.id('0a'), pg_temp.id('d1'), 'done', pg_temp.money(), null) as answer;
create temp table r2_close on commit drop as
  select jobs.close_job(pg_temp.id('0a'), pg_temp.id('d2'), 'customer_canceled', null,
                        'No one home') as answer;
reset role;
select set_config('request.jwt.claims', '', true);

create temp table r1_closed_at on commit drop as
  select closed_at from jobs.jobs where id = pg_temp.id('d1');
select is(
  jsonb_build_object(
    'closed', (select answer ->> 'outcome' from r1_close),
    'planned', pg_temp.planned('d1'),
    'items', pg_temp.items('d1', 'messaging.review_request',
                           (select closed_at from r1_closed_at))),
  jsonb_build_object(
    'closed', 'closed',
    'planned', jsonb_build_array(jsonb_build_object(
      'closed_at', (select closed_at from r1_closed_at), 'queued', true)),
    'items', jsonb_build_array(jsonb_build_object(
      'business', pg_temp.id('0a'), 'payload', jsonb_build_object('jobId', pg_temp.id('d1')),
      'state', 'waiting', 'requested_by', null, 'run_at_after', '02:00:00'))),
  'Given an arrived job, when it is closed done, then one review_requests row is written with queued_at set, and one waiting platform.queue row of the job''s business with kind ''messaging.review_request'', payload {jobId}, run_at the close time plus 2 hours and no requester'
);

select is(
  jsonb_build_object('closed', (select answer ->> 'outcome' from r2_close),
                     'planned', pg_temp.planned('d2'),
                     'items', pg_temp.items('d2', 'messaging.review_request')),
  '{"closed": "closed", "planned": [], "items": []}'::jsonb,
  'Given a job, when it is closed as customer canceled, then no review_requests row and no queue row is written'
);

create temp table replan on commit drop as
  select pg_temp.run(format('select messaging.plan_review_request(%L, %L, %L)',
                            pg_temp.id('0a'), pg_temp.id('d1'),
                            (select closed_at from r1_closed_at))) as state;
select is(
  jsonb_build_object('state', (select state from replan),
                     'items', jsonb_array_length(pg_temp.items('d1', 'messaging.review_request'))),
  '{"state": "ok", "items": 1}'::jsonb,
  'Given a job whose review request is already planned, when messaging.plan_review_request runs again, then no second queue row is written'
);

-- Rows planned before this change (never queued): d3 closed 3 hours ago, d4 1 hour ago, d5 25
-- hours ago. d6 has a waiting ReviewRequestDue outbox row the sweep wrote.
insert into messaging.review_requests (business_id, job_id, closed_at) values
  (pg_temp.id('0a'), pg_temp.id('d3'), now() - interval '3 hours'),
  (pg_temp.id('0a'), pg_temp.id('d4'), now() - interval '1 hour'),
  (pg_temp.id('0a'), pg_temp.id('d5'), now() - interval '25 hours'),
  (pg_temp.id('0a'), pg_temp.id('d6'), now() - interval '2 hours 10 minutes');
update messaging.review_requests set queued_at = now() - interval '5 minutes'
 where job_id = pg_temp.id('d6');
insert into platform.outbox (business_id, name, payload, occurred_at) values
  (pg_temp.id('0a'), 'ReviewRequestDue', jsonb_build_object('jobId', pg_temp.id('d6')),
   now() - interval '5 minutes');
create temp table r5_before on commit drop as
  select to_jsonb(r) as row from messaging.review_requests r where r.job_id = pg_temp.id('d5');
create temp table backfill on commit drop as select pg_temp.backfill() as state;

select is(
  jsonb_build_object('backfill', (select state from backfill),
                     'items', pg_temp.items('d3', 'messaging.review_request'),
                     'planned', pg_temp.planned('d3') -> 0 -> 'queued'),
  jsonb_build_object('backfill', 'ok',
                     'items', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'),
                       'payload', jsonb_build_object('jobId', pg_temp.id('d3')),
                       'state', 'waiting', 'requested_by', null, 'run_at_after', '00:00:00')),
                     'planned', true),
  'Given a review_requests row never queued and closed 3 hours ago, when the migration runs, then it gets one queue item due now and queued_at is set'
);

select is(
  jsonb_build_object('backfill', (select state from backfill),
                     'items', pg_temp.items('d4', 'messaging.review_request',
                                            now() - interval '1 hour'),
                     'planned', pg_temp.planned('d4') -> 0 -> 'queued'),
  jsonb_build_object('backfill', 'ok',
                     'items', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'),
                       'payload', jsonb_build_object('jobId', pg_temp.id('d4')),
                       'state', 'waiting', 'requested_by', null, 'run_at_after', '02:00:00')),
                     'planned', true),
  'Given a review_requests row never queued and closed 1 hour ago, when the migration runs, then it gets one queue item due at the close time plus 2 hours'
);

select is(
  jsonb_build_object(
    'backfill', (select state from backfill),
    'items', pg_temp.items('d5', 'messaging.review_request'),
    'row', (select to_jsonb(r) from messaging.review_requests r where r.job_id = pg_temp.id('d5'))),
  jsonb_build_object('backfill', 'ok', 'items', '[]'::jsonb,
                     'row', (select row from r5_before)),
  'Given a review_requests row never queued and closed more than 24 hours ago, when the migration runs, then no queue item is written and the row stays as it was'
);

select is(
  jsonb_build_object(
    'backfill', (select state from backfill),
    'items', pg_temp.items('d6', 'messaging.review_request'),
    'outbox', (select count(*) from platform.outbox o
                where o.name = 'ReviewRequestDue' and o.payload ->> 'jobId' = pg_temp.id('d6')::text)),
  jsonb_build_object('backfill', 'ok',
                     'items', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'),
                       'payload', jsonb_build_object('jobId', pg_temp.id('d6')),
                       'state', 'waiting', 'requested_by', null, 'run_at_after', '00:00:00')),
                     'outbox', 0),
  'Given a waiting ReviewRequestDue outbox row, when the migration runs, then it becomes one ''messaging.review_request'' queue item due now and the outbox row is gone'
);

select is(
  jsonb_build_object(
    'cron', (select count(*) from cron.job where jobname = 'queue-review-requests'),
    'sweep', to_regprocedure('messaging.sweep_review_requests()') is not null,
    'index', to_regclass('messaging.review_requests_due') is not null),
  '{"cron": 0, "sweep": false, "index": false}'::jsonb,
  'Given the migrations ran, when cron.job is read, then there is no ''queue-review-requests'' job, messaging.sweep_review_requests does not exist, and messaging.review_requests has no review_requests_due index'
);

-- Stuck job alert

select pg_temp.as_api(pg_temp.id('a1'));
create temp table s1_move on commit drop as
  select jobs.move_status(pg_temp.id('0a'), pg_temp.id('51'), 'on_the_way', null, null, null)
    as answer;
reset role;
select set_config('request.jwt.claims', '', true);

select is(
  jsonb_build_object(
    'status', (select status from jobs.jobs where id = pg_temp.id('51')),
    'items', pg_temp.items('51', 'messaging.stuck_job_alert',
                           (select status_changed_at from jobs.jobs where id = pg_temp.id('51')))),
  jsonb_build_object(
    'status', 'on_the_way',
    'items', jsonb_build_array(jsonb_build_object(
      'business', pg_temp.id('0a'), 'payload', jsonb_build_object('jobId', pg_temp.id('51')),
      'state', 'waiting', 'requested_by', null, 'run_at_after', '01:00:00'))),
  'Given a taken job, when it moves on the way, then one waiting queue row of the job''s business with kind ''messaging.stuck_job_alert'', payload {jobId}, run_at 60 minutes after the status change and no requester is written'
);

create temp table alerts (name text primary key, answer jsonb);
insert into alerts values ('52', pg_temp.alert('0a', '52'));
select is(
  jsonb_build_object('answer', (select answer from alerts where name = '52'),
                     'notified', pg_temp.stuck_for('52'),
                     'pushed', pg_temp.pushed_for('52')),
  jsonb_build_object('answer', '{"outcome": "ok", "notifications": 2}'::jsonb,
                     'notified', array[pg_temp.id('a0'), pg_temp.id('a3')],
                     'pushed', array[pg_temp.id('a0'), pg_temp.id('a3')]),
  'Given a job on the way for 61 minutes, when messaging.alert_stuck_job runs, then each job.assign holder gets one job_stuck notification for the job, and one NotificationSaved outbox row is written for each that pushes now'
);

insert into alerts values ('53', pg_temp.alert('0a', '53'));
select is(
  jsonb_build_object('answer', (select answer from alerts where name = '53'),
                     'notified', pg_temp.stuck_for('53'), 'pushed', pg_temp.pushed_for('53')),
  '{"answer": {"outcome": "skipped", "reason": "not_stuck"}, "notified": [], "pushed": []}'::jsonb,
  'Given a job on the way for 59 minutes, when messaging.alert_stuck_job runs, then it answers skipped not_stuck and nothing is written'
);

insert into alerts
  select n, pg_temp.alert('0a', n) from unnest(array['54', '55', '56', '57']) n;
select is(
  (select jsonb_agg(jsonb_build_object('answer', a.answer, 'notified', pg_temp.stuck_for(a.name),
                                       'pushed', pg_temp.pushed_for(a.name)) order by a.name)
     from alerts a where a.name in ('54', '55', '56', '57')),
  (select jsonb_agg(jsonb_build_object(
            'answer', '{"outcome": "skipped", "reason": "not_stuck"}'::jsonb,
            'notified', '[]'::jsonb, 'pushed', '[]'::jsonb))
     from generate_series(1, 4)),
  'Given a job that moved on from on the way (arrived, done, canceled) or was deleted, when messaging.alert_stuck_job runs, then it answers skipped not_stuck and nothing is written'
);

insert into alerts values ('71', pg_temp.alert('0c', '71'));
select is(
  jsonb_build_object('answer', (select answer from alerts where name = '71'),
                     'notified', pg_temp.stuck_for('71')),
  jsonb_build_object('answer', '{"outcome": "ok", "notifications": 2}'::jsonb,
                     'notified', array[pg_temp.id('c0'), pg_temp.id('c2')]),
  'Given a holder who turned the job_stuck category off, when messaging.alert_stuck_job runs, then that holder gets no notification and the others do'
);

select is(
  jsonb_build_object('notified', pg_temp.stuck_for('71'), 'pushed', pg_temp.pushed_for('71')),
  jsonb_build_object('notified', array[pg_temp.id('c0'), pg_temp.id('c2')],
                     'pushed', array[pg_temp.id('c0')]),
  'Given a holder in quiet hours, when messaging.alert_stuck_job runs, then the center row is saved and no NotificationSaved outbox row is written for it'
);

insert into alerts values ('5_again', pg_temp.alert('0a', '52'));
select is(
  jsonb_build_object(
    'first', (select answer ->> 'outcome' from alerts where name = '52'),
    'again', (select answer from alerts where name = '5_again') ->> 'outcome',
    'notifications', (select count(*) from messaging.notifications x
                       where x.job_id = pg_temp.id('52') and x.category = 'job_stuck'),
    'pushes', cardinality(pg_temp.pushed_for('52'))),
  '{"first": "ok", "again": "ok", "notifications": 2, "pushes": 2}'::jsonb,
  'Given messaging.alert_stuck_job already ran for a job, when it runs again, then no second notification and no second outbox row is written'
);

-- 52 was on the way before this change (no event); 51 moved after it.
select is(
  jsonb_build_object(
    'before', pg_temp.items('52', 'messaging.stuck_job_alert'),
    'after', jsonb_array_length(pg_temp.items('51', 'messaging.stuck_job_alert'))),
  '{"before": [], "after": 1}'::jsonb,
  'Given a job moved on the way before this migration, when the migration runs, then no stuck item is written for it'
);

-- Permissions

insert into alerts values ('cross', pg_temp.alert('0a', 'b1'));
select is(
  jsonb_build_object('answer', (select answer from alerts where name = 'cross'),
                     'notified', pg_temp.stuck_for('b1'), 'pushed', pg_temp.pushed_for('b1'),
                     'own_business', pg_temp.alert('0b', 'b1') ->> 'outcome'),
  '{"answer": {"outcome": "skipped", "reason": "not_stuck"}, "notified": [], "pushed": [],
    "own_business": "ok"}'::jsonb,
  'Given a ''messaging.stuck_job_alert'' item of business A naming a job of business B, when messaging.alert_stuck_job runs, then it answers skipped not_stuck and no one is notified'
);

select is(
  jsonb_build_object('answer', (select answer ->> 'outcome' from alerts where name = '52'),
                     'tech', pg_temp.id('a1') = any (pg_temp.stuck_for('52')),
                     'holders', cardinality(pg_temp.stuck_for('52'))),
  '{"answer": "ok", "tech": false, "holders": 2}'::jsonb,
  'Given a tech of the business without job.assign, when a job is stuck, then the tech gets no job_stuck notification'
);

-- Calls platform.enqueue as a role: 'ok' or the SQLSTATE it is refused with.
create function pg_temp.enqueue_as(r text, kind text) returns text language plpgsql as $$
declare
  state text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a0'), 'role', r)::text, true);
  execute format('set local role %I', r);
  state := pg_temp.run(format('select platform.enqueue(%L, %L, %L::jsonb, null)',
                              pg_temp.id('0a'), kind,
                              jsonb_build_object('jobId', pg_temp.id('51'))));
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return state;
end
$$;
select is(
  jsonb_build_object(
    'refused', (select jsonb_agg(pg_temp.enqueue_as(r, k) order by r, k)
                  from unnest(array['anon', 'authenticated', 'jovi_api']) r,
                       unnest(array['messaging.review_request', 'messaging.stuck_job_alert']) k),
    'kinds', (select count(*) from platform.queue_kinds k
               where k.kind in ('messaging.review_request', 'messaging.stuck_job_alert'))),
  '{"refused": ["42501", "42501", "42501", "42501", "42501", "42501"], "kinds": 0}'::jsonb,
  'Given roles authenticated, anon and jovi_api, when they call platform.enqueue with kind ''messaging.review_request'' or ''messaging.stuck_job_alert'', then it is refused with 42501 (no queue_kinds row)'
);

select is(
  jsonb_build_object(
    'plan_review_request',
      pg_temp.runners('messaging.plan_review_request(uuid,uuid,timestamp with time zone)'),
    'plan_stuck_alert',
      pg_temp.runners('messaging.plan_stuck_alert(uuid,uuid,timestamp with time zone)'),
    'jobs_plan_stuck_alert', pg_temp.runners('jobs.plan_stuck_alert()'),
    'stuck_since', pg_temp.runners('jobs.stuck_since(uuid,uuid)')),
  '{"plan_review_request": [], "plan_stuck_alert": [], "jobs_plan_stuck_alert": [],
    "stuck_since": []}'::jsonb,
  'Given roles authenticated, anon, service_role and jovi_api, when they call messaging.plan_review_request, messaging.plan_stuck_alert, jobs.plan_stuck_alert or jobs.stuck_since, then they are refused'
);

select is(
  pg_temp.runners('messaging.alert_stuck_job(uuid,uuid)'),
  array['jovi_api'],
  'Given roles authenticated, anon and service_role, when they call messaging.alert_stuck_job, then they are refused; only jovi_api may call it'
);

-- Wiring in the database: the on-the-way trigger, the backfill step granted to no one, and the
-- one-per-person index.
select is(
  (select jsonb_agg(jsonb_build_object('name', t.tgname,
                                       'function', t.tgfoid::regprocedure::text))
     from pg_trigger t
    where t.tgrelid = 'jobs.job_events'::regclass and t.tgname = 'plan_stuck_alert'),
  '[{"name": "plan_stuck_alert", "function": "jobs.plan_stuck_alert()"}]'::jsonb,
  'Given the on-the-way trigger on jobs.job_events, when it is looked up, then it is plan_stuck_alert running jobs.plan_stuck_alert()'
);

select is(
  pg_temp.runners('messaging.backfill_review_request_queue()'),
  '{}'::text[],
  'and the review request backfill step is granted to no one'
);

select is(
  (select pg_get_indexdef(i.indexrelid) like '%(job_id, user_id) WHERE (category = ''job_stuck''::text)'
     from pg_index i where i.indexrelid = to_regclass('messaging.notifications_one_stuck')
      and i.indisunique),
  true,
  'and messaging.notifications_one_stuck keeps one job_stuck notification per job and person'
);

select * from finish();
rollback;
