-- B128 acceptance "Event" and "Permissions" (and the database side of "Email"): the
-- JobMovedOnTheWay outbox row and messaging.on_the_way_email.
-- Spec: agent-os/specs/2026-12-19-0026-on-the-way-email
-- The API moves jobs as jobs.move_status under the role jovi_api with the caller's claims, and
-- reads messaging.on_the_way_email with no caller (asSystem). Rows are read as the database
-- owner. Every call to the new function goes through pg_temp.answer, so one red line does not
-- stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000001280' || s)::uuid
$$;

-- Fixtures, as the database owner. Olive owns Lock Pros (with an address); Dani and a tech with
-- no saved name are its techs. Bob owns Bob Locks (no address). Gone Locks is removed later.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550128010', now()),
  (pg_temp.id('a1'), '+15550128011', now()),
  (pg_temp.id('a2'), '+15550128012', now()),
  (pg_temp.id('b0'), '+15550128020', now()),
  (pg_temp.id('c0'), '+15550128030', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550128010', 'Olive'),
  (pg_temp.id('a1'), '+15550128011', 'Dani'),
  (pg_temp.id('a2'), '+15550128012', null),
  (pg_temp.id('b0'), '+15550128020', 'Bob'),
  (pg_temp.id('c0'), '+15550128030', 'Cy');
insert into identity.businesses (id, name, time_zone, default_tech_percent, address_street,
                                 address_unit, address_city, address_region, address_postal_code,
                                 address_country) values
  (pg_temp.id('0a'), 'Lock Pros', 'America/Chicago', 40, '412 7th St', 'Suite 2', 'Austin', 'TX',
   '78701', 'US'),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 35, null, null, null, null, null, null),
  (pg_temp.id('0c'), 'Gone Locks', 'America/Chicago', 35, '1 Old Rd', null, 'Austin', 'TX',
   '78702', 'US');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner'),
  (pg_temp.id('cd'), pg_temp.id('0c'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0c'), pg_temp.id('cd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null, true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null, true),
  (pg_temp.id('0c'), pg_temp.id('c0'), pg_temp.id('cd'), null, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('e2'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e3'), pg_temp.id('0c'), 'rekey', 'Rekey', 'key', 60);
-- Carla has an email, Nora has none, Sue unsubscribed from Lock Pros. Ella is Bob's, Gus is Gone's.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551280001', 'Carla', '1 Main St', 3, 'carla@example.com'),
  (pg_temp.id('f2'), pg_temp.id('0a'), '+15551280002', 'Nora', '2 Main St', 1, null),
  (pg_temp.id('f3'), pg_temp.id('0a'), '+15551280003', 'Sue', '3 Main St', 1, 'sue@example.com'),
  (pg_temp.id('f4'), pg_temp.id('0b'), '+15551280004', 'Ella', '9 Elm St', 1, 'ella@example.com'),
  (pg_temp.id('f5'), pg_temp.id('0c'), '+15551280005', 'Gus', '1 Old Rd', 1, 'gus@example.com');

-- Lock Pros jobs, accepted: c1-c3, c5, c9, d3 Dani's for Carla (d3: Sue), c7 the nameless tech's,
-- c8 Dani's for Nora. d1 is new (no tech). d2 is on the way and deleted later.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  select pg_temp.id(n), pg_temp.id('0a'),
         case n when 'c8' then pg_temp.id('f2') when 'd3' then pg_temp.id('f3') else pg_temp.id('f1') end,
         pg_temp.id('e1'), '1 Main St', pg_temp.id('a0'), 'accepted',
         case n when 'c7' then pg_temp.id('a2') else pg_temp.id('a1') end
    from unnest(array['c1', 'c2', 'c3', 'c5', 'c7', 'c8', 'c9', 'd3']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  (pg_temp.id('d1'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
   pg_temp.id('a0'), 'new', null),
  (pg_temp.id('d2'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
   pg_temp.id('a0'), 'on_the_way', pg_temp.id('a1')),
  (pg_temp.id('b1'), pg_temp.id('0b'), pg_temp.id('f4'), pg_temp.id('e2'), '9 Elm St',
   pg_temp.id('b0'), 'on_the_way', pg_temp.id('b0')),
  (pg_temp.id('91'), pg_temp.id('0c'), pg_temp.id('f5'), pg_temp.id('e3'), '1 Old Rd',
   pg_temp.id('c0'), 'on_the_way', pg_temp.id('c0'));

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

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- Moves a job of Lock Pros (or the given business) as the current caller.
create function pg_temp.move(n text, to_status text, business text default '0a') returns jsonb
language sql as $$
  select jobs.move_status(pg_temp.id(business), pg_temp.id(n), to_status, null, null, null)
$$;

-- JobMovedOnTheWay outbox rows of a job (as the owner).
create function pg_temp.on_the_way_rows(n text) returns bigint language sql as $$
  select count(*) from platform.outbox
   where name = 'JobMovedOnTheWay' and payload ->> 'jobId' = pg_temp.id(n)::text
$$;

-- The on_the_way event ids of a job (as the owner).
create function pg_temp.on_the_way_events(n text) returns uuid[] language sql as $$
  select coalesce(array_agg(e.id order by e.id), '{}') from jobs.job_events e
   where e.job_id = pg_temp.id(n) and e.to_status = 'on_the_way'
$$;

-- messaging.on_the_way_email for (business, job, event), as the API with no caller.
create function pg_temp.email(business text, n text, event uuid) returns jsonb language sql as $$
  select pg_temp.answer(format('select messaging.on_the_way_email(%L, %L, %L)',
                               pg_temp.id(business), pg_temp.id(n), event))
$$;

-- Event

create temp table outbox_before on commit drop as select id from platform.outbox;
select pg_temp.as_api(pg_temp.id('a1'));
create temp table c1_move on commit drop as select pg_temp.move('c1', 'on_the_way') as answer;
reset role;
select is(
  (select jsonb_build_object(
     'moved', (select answer ->> 'outcome' from c1_move),
     'rows', (select jsonb_agg(jsonb_build_object('name', o.name, 'business', o.business_id,
                                                  'payload', o.payload))
                from platform.outbox o where o.id not in (select id from outbox_before)))),
  jsonb_build_object(
    'moved', 'moved',
    'rows', jsonb_build_array(jsonb_build_object(
      'name', 'JobMovedOnTheWay', 'business', pg_temp.id('0a'),
      'payload', jsonb_build_object('jobId', pg_temp.id('c1'),
                                    'eventId', (pg_temp.on_the_way_events('c1'))[1])))),
  'Given a job accepted, when it moves to on_the_way, then one JobMovedOnTheWay outbox row is written with the job''s business and payload {jobId, eventId} of the new job event, and nothing else'
);

select pg_temp.as_api(pg_temp.id('a1'));
create temp table c1_again on commit drop as select pg_temp.move('c1', 'on_the_way') as answer;
reset role;
select is(
  (select answer ->> 'outcome' from c1_again) || '/' || pg_temp.on_the_way_rows('c1'),
  'moved/1',
  'Given a job already on_the_way, when it is moved to on_the_way again, then no new outbox row is written'
);

-- c3 goes on the way, arrives and is done; c5 goes on the way and is canceled; c2 by the owner.
select pg_temp.as_api(pg_temp.id('a1'));
create temp table walks on commit drop as select pg_temp.move('c3', 'on_the_way') as answer;
insert into walks select pg_temp.move('c5', 'on_the_way');
insert into walks select pg_temp.move('c3', 'arrived');
insert into walks select pg_temp.move('c8', 'on_the_way');
insert into walks select pg_temp.move('d3', 'on_the_way');
insert into walks select pg_temp.move('c9', 'on_the_way');
select pg_temp.as_api(pg_temp.id('a2'));
insert into walks select pg_temp.move('c7', 'on_the_way');
select pg_temp.as_api(pg_temp.id('a0'));
insert into walks select pg_temp.move('c2', 'on_the_way');
reset role;
select set_config('request.jwt.claims', '', true);
update jobs.jobs set status = 'done' where id = pg_temp.id('c3');
update jobs.jobs set status = 'canceled' where id = pg_temp.id('c5');
select is(
  (select jsonb_build_object(
     'moves', (select jsonb_agg(answer ->> 'outcome') from walks),
     'statuses', (select jsonb_agg(status order by id) from jobs.jobs
                   where id in (pg_temp.id('c3'), pg_temp.id('c5'))),
     'c3', pg_temp.on_the_way_rows('c3'), 'c5', pg_temp.on_the_way_rows('c5'))),
  '{"moves": ["moved", "moved", "moved", "moved", "moved", "moved", "moved", "moved"],
    "statuses": ["done", "canceled"], "c3": 1, "c5": 1}'::jsonb,
  'Given a job on_the_way, when it moves to arrived, done or canceled, then no JobMovedOnTheWay row is written'
);

create temp table outbox_before_fail on commit drop as select id from platform.outbox;
select pg_temp.as_api(pg_temp.id('a0'));
create temp table failed_moves on commit drop as
  select pg_temp.move('d1', 'on_the_way') ->> 'outcome' as outcome;
insert into failed_moves select pg_temp.move('b1', 'on_the_way') ->> 'outcome';
reset role;
select is(
  (select jsonb_build_object(
     'outcomes', (select jsonb_agg(outcome) from failed_moves),
     'new_rows', (select count(*) from platform.outbox
                   where id not in (select id from outbox_before_fail)))),
  '{"outcomes": ["illegal", "not_found"], "new_rows": 0}'::jsonb,
  'Given a move to on_the_way that fails (illegal or not_found), when it returns, then no outbox row is written'
);

-- Email facts

-- Sue unsubscribes from Lock Pros (B125). c9 is taken back, then accepted and moved again.
-- d2 is deleted; Gone Locks is removed.
create temp table c9_first on commit drop as select pg_temp.on_the_way_events('c9') as events;
select pg_temp.as_api(null);
select messaging.unsubscribe_email(pg_temp.id('0a'), 'sue@example.com') ->> 'outcome' as unsubscribe;
select pg_temp.as_api(pg_temp.id('a0'));
select dispatch.take_back_job(pg_temp.id('0a'), pg_temp.id('c9')) ->> 'outcome' as take_back;
reset role;
create temp table c9_taken_back on commit drop as
  select pg_temp.email('0a', 'c9', (select events[1] from c9_first)) as answer;
select set_config('request.jwt.claims', '', true);
update jobs.jobs set tech_id = pg_temp.id('a1'), status = 'accepted' where id = pg_temp.id('c9');
select pg_temp.as_api(pg_temp.id('a1'));
select pg_temp.move('c9', 'on_the_way') ->> 'outcome' as moved_again;
reset role;
update jobs.jobs set deleted_at = now() where id = pg_temp.id('d2');
update identity.businesses set deleted_at = now() where id = pg_temp.id('0c');

select is(
  pg_temp.email('0a', 'c1', (pg_temp.on_the_way_events('c1'))[1]),
  jsonb_build_object('outcome', 'send', 'to', 'carla@example.com', 'techName', 'Dani',
                     'name', 'Lock Pros', 'suppressed', false, 'logoId', null, 'phone', null,
                     'customerName', 'Carla', 'title', 'Car lockout', 'jobAddress', '1 Main St',
                     'scheduledAt', null, 'timeZone', 'America/Chicago',
                     'address', '{"street": "412 7th St", "unit": "Suite 2", "city": "Austin",
                                  "region": "TX", "postal_code": "78701", "country": "US"}'::jsonb),
  'Given a customer with an email and a tech named Dani in business "Lock Pros", when messaging.on_the_way_email is called for the JobMovedOnTheWay event, then it answers send with the address, techName Dani, the customer''s name, the job''s type, address and time, the business name, phone and postal address, not suppressed'
);

select is(
  jsonb_build_array(pg_temp.email('0a', 'c2', (pg_temp.on_the_way_events('c2'))[1]),
                    pg_temp.email('0a', 'c1', (pg_temp.on_the_way_events('c1'))[1])) ->> 0,
  jsonb_build_object('outcome', 'send', 'to', 'carla@example.com', 'techName', 'Dani',
                     'name', 'Lock Pros', 'suppressed', false, 'logoId', null, 'phone', null,
                     'customerName', 'Carla', 'title', 'Car lockout', 'jobAddress', '1 Main St',
                     'scheduledAt', null, 'timeZone', 'America/Chicago',
                     'address', '{"street": "412 7th St", "unit": "Suite 2", "city": "Austin",
                                  "region": "TX", "postal_code": "78701", "country": "US"}'::jsonb)::text,
  'Given the tech or the owner moved the job on the way, when the event is delivered, then the same email goes (the business sends it, not the person)'
);

select is(
  (select jsonb_build_object('outcome', a ->> 'outcome', 'techName', a -> 'techName')
     from pg_temp.email('0a', 'c7', (pg_temp.on_the_way_events('c7'))[1]) a),
  '{"outcome": "send", "techName": null}'::jsonb,
  'Given a tech with no saved name, when messaging.on_the_way_email is called, then it answers send with techName null'
);

select is(
  pg_temp.email('0a', 'c8', (pg_temp.on_the_way_events('c8'))[1]),
  '{"outcome": "skipped", "reason": "no_email"}'::jsonb,
  'Given a customer with no email, when messaging.on_the_way_email is called, then it answers skipped no_email'
);

select is(
  (select jsonb_build_object('outcome', a ->> 'outcome', 'to', a ->> 'to', 'suppressed', a -> 'suppressed')
     from pg_temp.email('0a', 'd3', (pg_temp.on_the_way_events('d3'))[1]) a),
  '{"outcome": "send", "to": "sue@example.com", "suppressed": true}'::jsonb,
  'Given an address on the business''s unsubscribe list, when messaging.on_the_way_email is called, then it answers send with suppressed true (the API skips it)'
);

select is(
  jsonb_build_array(
    pg_temp.email('0a', 'c3', (pg_temp.on_the_way_events('c3'))[1]),
    pg_temp.email('0a', 'c5', (pg_temp.on_the_way_events('c5'))[1]),
    (select answer from c9_taken_back)),
  '[{"outcome": "skipped", "reason": "not_on_the_way"},
    {"outcome": "skipped", "reason": "not_on_the_way"},
    {"outcome": "skipped", "reason": "not_on_the_way"}]'::jsonb,
  'Given the job already moved to arrived, was canceled or was taken back before delivery, when messaging.on_the_way_email is called, then it answers skipped not_on_the_way'
);

select is(
  (select jsonb_build_object(
     'rows', pg_temp.on_the_way_rows('c9'),
     'events', cardinality(pg_temp.on_the_way_events('c9')),
     'answer', pg_temp.email('0a', 'c9', e) ->> 'outcome',
     'payload_has_new_event', exists (select 1 from platform.outbox o
                                       where o.name = 'JobMovedOnTheWay'
                                         and o.payload ->> 'eventId' = e::text))
     from (select e from unnest(pg_temp.on_the_way_events('c9')) e
            where e not in (select unnest(events) from c9_first)) fresh),
  '{"rows": 2, "events": 2, "answer": "send", "payload_has_new_event": true}'::jsonb,
  'Given the job moved on the way again later (a new event), when it is delivered, then a second outbox row carries the new event and the function answers send for it'
);

select is(
  jsonb_build_array(
    pg_temp.email('0a', 'd2', (pg_temp.on_the_way_events('d2'))[1]),
    pg_temp.email('0c', '91', (pg_temp.on_the_way_events('91'))[1])),
  '[{"outcome": "skipped", "reason": "not_found"},
    {"outcome": "skipped", "reason": "not_found"}]'::jsonb,
  'Given a deleted job or a removed business, when messaging.on_the_way_email is called, then it answers skipped not_found'
);

-- d4 is on the way, taken back and moved on the way again, all three events at one instant
-- (one transaction, or a clock that did not move): the newer event sends, the older is stale.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.id('d4'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
          pg_temp.id('a0'), 'on_the_way', pg_temp.id('a1'));
insert into jobs.job_events (id, business_id, job_id, from_status, to_status, occurred_at)
  values (pg_temp.id('71'), pg_temp.id('0a'), pg_temp.id('d4'), 'accepted', 'on_the_way',
          '2026-12-19 10:00:00+00');
insert into jobs.job_events (id, business_id, job_id, from_status, to_status, occurred_at)
  values (pg_temp.id('72'), pg_temp.id('0a'), pg_temp.id('d4'), 'on_the_way', 'accepted',
          '2026-12-19 10:00:00+00');
insert into jobs.job_events (id, business_id, job_id, from_status, to_status, occurred_at)
  values (pg_temp.id('73'), pg_temp.id('0a'), pg_temp.id('d4'), 'accepted', 'on_the_way',
          '2026-12-19 10:00:00+00');

select is(
  jsonb_build_array(pg_temp.email('0a', 'd4', pg_temp.id('71')) ->> 'outcome',
                    pg_temp.email('0a', 'd4', pg_temp.id('71')) ->> 'reason',
                    pg_temp.email('0a', 'd4', pg_temp.id('73')) ->> 'outcome'),
  '["skipped", "not_on_the_way", "send"]'::jsonb,
  'Given a job taken back and moved on the way again at the same instant (events with one time), when the older event is delivered, then nothing is sent and the newer event sends'
);

-- Permissions

select is(
  jsonb_build_array(
    pg_temp.email('0a', 'b1', (pg_temp.on_the_way_events('b1'))[1]),
    (select jsonb_build_object('outcome', a ->> 'outcome', 'address', a -> 'address')
       from pg_temp.email('0b', 'b1', (pg_temp.on_the_way_events('b1'))[1]) a)),
  '[{"outcome": "skipped", "reason": "not_found"},
    {"outcome": "send", "address": null}]'::jsonb,
  'Given a JobMovedOnTheWay of business A naming a job of business B, when it is delivered, then it answers not_found (and B''s own job, with no postal address, answers send with address null)'
);

select is(
  pg_temp.email('0a', 'c1', (pg_temp.on_the_way_events('c2'))[1]),
  '{"outcome": "skipped", "reason": "not_found"}'::jsonb,
  'Given an event id of another job, when messaging.on_the_way_email is called, then it answers not_found'
);

select is(
  pg_temp.runners('messaging.on_the_way_email(uuid,uuid,uuid)'),
  array['jovi_api'],
  'Given roles authenticated, anon and service_role, when they call messaging.on_the_way_email, then they are refused; only jovi_api may call it'
);

-- The trigger that writes the row: a new one on jobs.job_events, its function run by no role.
select is(
  (select jsonb_agg(jsonb_build_object('runners', pg_temp.runners(t.tgfoid::regprocedure::text)))
     from pg_trigger t
    where t.tgrelid = 'jobs.job_events'::regclass and not t.tgisinternal
      and t.tgname not in ('refuse_update_delete', 'refuse_truncate', 'audit',
                           'plan_review_request', 'plan_stuck_alert', 'end_open_links')),
  '[{"runners": []}]'::jsonb,
  'Given the JobMovedOnTheWay trigger on jobs.job_events, when its function''s grants are checked, then no role may call it'
);

-- Door functions are granted to no one: service_role runs only the RLS helpers it ran before
-- (authenticated and anon: business_isolation.sql; jovi_api: its allow list there).
select is(
  (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('jobs', 'customers', 'identity', 'messaging', 'platform', 'dispatch')
      and p.prosecdef and has_function_privilege('service_role', p.oid, 'EXECUTE')),
  array['platform.can(uuid,text)', 'platform.my_business_ids()',
        'platform.my_business_ids_with(text)'],
  'Given roles authenticated, anon and service_role, when they call the door functions, then they are refused'
);

select * from finish();
rollback;
