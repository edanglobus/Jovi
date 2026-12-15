-- B109 acceptance: the owner takes back or reassigns a job a tech already took.
-- Spec: agent-os/specs/2026-12-15-1947-take-back-job
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Ids: people and jobs end in 0001090000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000109' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dan() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.max() returns uuid language sql immutable as $$ select pg_temp.id('0000a4') $$;
create function pg_temp.ivy() returns uuid language sql immutable as $$ select pg_temp.id('0000a5') $$;
create function pg_temp.tia() returns uuid language sql immutable as $$ select pg_temp.id('0000a6') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0000a7') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.bea() returns uuid language sql immutable as $$ select pg_temp.id('0000b1') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan, Tia (quiet hours now),
-- Sam (job_changed off) and Max (disabled) are its techs; Ivy is office staff who only sees
-- jobs. Bob owns Bob Locks; Bea is its tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15551092010', now()),
  (pg_temp.ann(), '+15551092011', now()),
  (pg_temp.dan(), '+15551092013', now()),
  (pg_temp.max(), '+15551092014', now()),
  (pg_temp.ivy(), '+15551092015', now()),
  (pg_temp.tia(), '+15551092016', now()),
  (pg_temp.sam(), '+15551092017', now()),
  (pg_temp.bob(), '+15551092020', now()),
  (pg_temp.bea(), '+15551092021', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15551092010', 'Olive'),
  (pg_temp.ann(), '+15551092011', 'Ann'),
  (pg_temp.dan(), '+15551092013', 'Dan'),
  (pg_temp.max(), '+15551092014', 'Max'),
  (pg_temp.ivy(), '+15551092015', 'Ivy'),
  (pg_temp.tia(), '+15551092016', 'Tia'),
  (pg_temp.sam(), '+15551092017', 'Sam'),
  (pg_temp.bob(), '+15551092020', 'Bob'),
  (pg_temp.bea(), '+15551092021', 'Bea');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000ac'), pg_temp.key_pro(), 'office', 'Office'),
  (pg_temp.id('0000bd'), pg_temp.bob_locks(), 'owner', 'Owner'),
  (pg_temp.id('0000be'), pg_temp.bob_locks(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('0000ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000be'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ac'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.dan(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.max(), pg_temp.id('0000ae'), false),
  (pg_temp.key_pro(), pg_temp.tia(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.ivy(), pg_temp.id('0000ac'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true),
  (pg_temp.bob_locks(), pg_temp.bea(), pg_temp.id('0000be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
-- Carla is the customer of every Key Pro job but c1, which is Dora's alone.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15551112222', 'Carla', '1 Main St', 12),
  (pg_temp.id('0000f2'), pg_temp.key_pro(), '+15551113333', 'Dora', '7 Oak St', 1);

-- Key Pro jobs, written straight in their state.
-- c1 accepted (Ann, by offer, Dora) | c2 on the way (Ann) | c3 accepted (Ann), to Dan |
-- c4 accepted (Ann) 2027-01-06 10:00, to Olive | c5 accepted (Tia) | c6 urgent, accepted (Tia) | c7 accepted (Sam)
-- | c8 accepted by Olive ("I'll take it") | c9 accepted (Ann) 15:00, to Dan | ca accepted (Dan)
-- 15:15 | cb accepted (Ann), to a bad tech | cc accepted (Ann), asked again for Ann | cd new |
-- ce offered (Dan open) | cf arrived (Ann) | d0 done (Ann) | d1 canceled | d2 new, a tech asked |
-- d3 accepted (Ann), nobody may take it back
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       scheduled_at, accepted_at, cancel_reason, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), pg_temp.key_pro(), pg_temp.id(j.customer), pg_temp.id('0000e1'),
         j.status, j.tech, '1 Main St, Austin', j.urgent, j.scheduled_at,
         case when j.tech is not null then now() end,
         case when j.status = 'canceled' then 'Customer left' end,
         case when j.status in ('done', 'canceled') then now() end,
         case when j.status in ('done', 'canceled') then pg_temp.olive() end,
         pg_temp.olive()
    from (values
      ('c1', 'accepted', pg_temp.ann(), false, null::timestamptz, '0000f2'),
      ('c2', 'on_the_way', pg_temp.ann(), false, null, '0000f1'),
      ('c3', 'accepted', pg_temp.ann(), false, null, '0000f1'),
      ('c4', 'accepted', pg_temp.ann(), false, '2027-01-06T10:00:00Z', '0000f1'),
      ('c5', 'accepted', pg_temp.tia(), false, null, '0000f1'),
      ('c6', 'accepted', pg_temp.tia(), true, null, '0000f1'),
      ('c7', 'accepted', pg_temp.sam(), false, null, '0000f1'),
      ('c8', 'accepted', pg_temp.olive(), false, null, '0000f1'),
      ('c9', 'accepted', pg_temp.ann(), false, '2027-01-05T15:00:00Z', '0000f1'),
      ('ca', 'accepted', pg_temp.dan(), false, '2027-01-05T15:15:00Z', '0000f1'),
      ('cb', 'accepted', pg_temp.ann(), false, null, '0000f1'),
      ('cc', 'accepted', pg_temp.ann(), false, null, '0000f1'),
      ('cd', 'new', null, false, null, '0000f1'),
      ('ce', 'offered', null, false, null, '0000f1'),
      ('cf', 'arrived', pg_temp.ann(), false, null, '0000f1'),
      ('d0', 'done', pg_temp.ann(), false, null, '0000f1'),
      ('d1', 'canceled', null, false, null, '0000f1'),
      ('d2', 'new', null, false, null, '0000f1'),
      ('d3', 'accepted', pg_temp.ann(), false, null, '0000f1')
    ) as j (n, status, tech, urgent, scheduled_at, customer);
-- c1 went out to Ann, Dan and Tia: Ann took it, Dan's offer answers taken, Tia declined.
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.ann(), pg_temp.olive(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.dan(), pg_temp.olive(), 'taken', now()),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.tia(), pg_temp.olive(), 'declined', now()),
  (pg_temp.key_pro(), pg_temp.job('ce'), pg_temp.dan(), pg_temp.olive(), null, null);
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.key_pro(), pg_temp.sam(), 'job_changed', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.key_pro(), pg_temp.tia(),
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The person takes job n back under the business (to a tech, or to Unassigned when tech is
-- null); a failure answers {error: sqlstate} and rolls back only itself.
create function pg_temp.take_back(person uuid, business uuid, n text, tech uuid default null,
  allow_overlap boolean default false) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    execute 'select dispatch.take_back_job($1, $2, $3, $4)' into answer
      using business, pg_temp.job(n), tech, allow_overlap;
  exception when others then
    answer := jsonb_build_object('error', sqlstate, 'message', sqlerrm);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- Reads as the database owner.
create function pg_temp.row_of(n text) returns jobs.jobs language sql as $$
  select * from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.state(n text) returns text language sql as $$
  select status || ' ' || coalesce(tech_id::text, 'no tech') from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.offer_answer(n text, tech uuid) returns text language sql as $$
  select coalesce(answer, 'open') from dispatch.job_offers where job_id = pg_temp.job(n) and tech_id = tech
$$;
create function pg_temp.notes(n text) returns integer language sql as $$
  select count(*)::integer from messaging.notifications where job_id = pg_temp.job(n)
$$;
create function pg_temp.notes_for(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and user_id = person and category = 'job_changed'
$$;
create function pg_temp.pushes(n text) returns integer language sql as $$
  select count(*)::integer from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(n)::text
$$;
-- Status events the owner wrote on the job (fixtures write none).
create function pg_temp.owner_events(n text) returns integer language sql as $$
  select count(*)::integer from jobs.job_events
   where job_id = pg_temp.job(n) and user_id = pg_temp.olive() and from_status is not null
$$;

-- Reads as a signed-in user (RLS applies), then goes back to the owner.
create function pg_temp.seen_by(person uuid, statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute statement into answer;
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  reset role;
  return answer;
end
$$;

-- What the API's work view answers the person for the job, then back to the owner.
create function pg_temp.work_outcome(person uuid, n text) returns text language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    answer := jobs.work_view(pg_temp.key_pro(), pg_temp.job(n));
  exception when others then
    answer := jsonb_build_object('outcome', 'error ' || sqlstate);
  end;
  reset role;
  return answer ->> 'outcome';
end
$$;

-- Olive takes the jobs back or reassigns them. Each answer is kept by name.
create temp table answers (name text primary key, answer jsonb);
insert into answers values
  ('c1', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c1')),
  ('c2', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c2')),
  ('c3', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c3', pg_temp.dan())),
  ('c4', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c4', pg_temp.olive())),
  ('c5', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c5')),
  ('c6', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c6')),
  ('c7', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c7')),
  ('c8', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c8')),
  ('c9 busy', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c9', pg_temp.dan())),
  ('cb max', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cb', pg_temp.max())),
  ('cb ivy', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cb', pg_temp.ivy())),
  ('cb bea', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cb', pg_temp.bea())),
  ('cc', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cc', pg_temp.ann())),
  ('cd', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cd')),
  ('ce', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'ce')),
  ('cf', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cf')),
  ('cf ann', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'cf', pg_temp.ann())),
  ('d0 ann', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'd0', pg_temp.ann())),
  ('d0', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'd0')),
  ('d1', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'd1')),
  ('d2', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'd2', pg_temp.dan()));
create function pg_temp.answer(name text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = answer.name
$$;

-- Database

-- The board as Olive sees it through the API.
select pg_temp.as_caller(pg_temp.olive());
create temp table board as select jobs.board(pg_temp.key_pro()) as board;
reset role;
select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.answer(n) #>> '{job,status}',
           (pg_temp.row_of(n)).status, (pg_temp.row_of(n)).tech_id, (pg_temp.row_of(n)).accepted_at,
           (select r ->> 'status' || ' ' || coalesce(r ->> 'tech_id', 'no tech')
              from board, jsonb_array_elements(board.board -> 'open_now') r
             where r ->> 'id' = pg_temp.job(n)::text)
      from unnest(array['c1', 'c2']) n order by n$$,
  $$values ('c1', 'taken_back', 'new', 'new', null::uuid, null::timestamptz, 'new no tech'),
           ('c2', 'taken_back', 'new', 'new', null::uuid, null::timestamptz, 'new no tech')$$,
  'Given an accepted and an on the way job, when the owner takes each back with no tech, then each is `new` with no tech and no `accepted_at`, and shows under Unassigned on the board'
);

select results_eq(
  $$select e.job_id, e.from_status, e.to_status, e.user_id from jobs.job_events e
     where e.job_id in (pg_temp.job('c1'), pg_temp.job('c2')) and e.from_status is not null
     order by e.job_id$$,
  $$values (pg_temp.job('c1'), 'accepted', 'new', pg_temp.olive()),
           (pg_temp.job('c2'), 'on_the_way', 'new', pg_temp.olive())$$,
  'Given a taken job, when the owner takes it back, then it has one status event from the old status to `new` by the owner'
);

select results_eq(
  $$select pg_temp.answer('c3') ->> 'outcome', pg_temp.answer('c3') #>> '{job,status}',
           pg_temp.state('c3'),
           (select string_agg(e.from_status || '>' || e.to_status, ', ' order by e.to_status desc)
              from jobs.job_events e
             where e.job_id = pg_temp.job('c3') and e.from_status is not null),
           pg_temp.owner_events('c3')$$,
  $$values ('taken_back', 'accepted', 'accepted ' || pg_temp.dan(), 'accepted>new, new>accepted', 2)$$,
  'Given an accepted job, when the owner reassigns it to another tech, then it is `accepted` with the new tech, with one event to `new` and one from `new` to `accepted`, both by the owner'
);

select results_eq(
  $$values (pg_temp.answer('c4') ->> 'outcome', pg_temp.state('c4'))$$,
  $$values ('taken_back', 'accepted ' || pg_temp.olive())$$,
  'Given an accepted job, when the owner reassigns it to themselves, then it is `accepted` with the owner as its tech'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table ann_accept_again as
  select coalesce(dispatch.accept_offer(pg_temp.key_pro(), pg_temp.job('c1')) ->> 'outcome', 'null') as outcome;
reset role;
select results_eq(
  $$values (pg_temp.offer_answer('c1', pg_temp.ann())), (pg_temp.offer_answer('c1', pg_temp.dan())),
           (pg_temp.offer_answer('c1', pg_temp.tia())),
           (pg_temp.answer('c1') ->> 'outcome' || ' ' || (select outcome from ann_accept_again)),
           (pg_temp.state('c1'))$$,
  $$values ('taken'), ('taken'), ('declined'), ('taken_back taken'), ('new no tech')$$,
  'Given a job taken by offer, when the owner takes it back, then the old tech''s offer answers `taken`, their accept answers taken, and the other offers stay as they were'
);

select results_eq(
  $$values (pg_temp.answer('c1') ->> 'outcome'),
           (pg_temp.seen_by(pg_temp.ann(), format('select count(*)::text from jobs.jobs where id = %L', pg_temp.job('c1')))),
           (pg_temp.seen_by(pg_temp.ann(), format('select count(*)::text from customers.customers where id = %L', pg_temp.id('0000f2')))),
           (pg_temp.work_outcome(pg_temp.ann(), 'c1')),
           (pg_temp.work_outcome(pg_temp.ann(), 'cc'))$$,
  $$values ('taken_back'), ('0'), ('0'), ('not_found'), ('found')$$,
  'Given a taken job, when the owner takes it back, then the old tech can no longer read its work, address or customer'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', (pg_temp.answer(n) ->> 'tech_notified')::boolean,
           pg_temp.notes_for(n, pg_temp.ann()), pg_temp.notes(n) - pg_temp.notes_for(n, pg_temp.ann())
      from unnest(array['c1', 'c3']) n order by n$$,
  $$values ('c1', 'taken_back', true, 1, 0), ('c3', 'taken_back', true, 1, 0)$$,
  'Given a taken job, when the owner takes it back or reassigns it, then the old tech gets one `job_changed` notification for the job and no one else gets one'
);

select is(
  (select jsonb_agg(o.payload - 'notificationId' || jsonb_build_object('matches', (o.payload ->> 'notificationId')::uuid = n.id))
     from platform.outbox o
     join messaging.notifications n on n.id = (o.payload ->> 'notificationId')::uuid
    where o.name = 'NotificationSaved' and n.job_id = pg_temp.job('c1') and n.category = 'job_changed'),
  jsonb_build_array(jsonb_build_object('userId', pg_temp.ann(), 'jobId', pg_temp.job('c1'),
                                       'category', 'job_changed', 'matches', true)),
  'Given a `job_changed` that should push, when the take-back saves it, then one `NotificationSaved` outbox row is written in the same transaction'
);

select results_eq(
  $$values (pg_temp.answer('c5') ->> 'outcome', pg_temp.notes_for('c5', pg_temp.tia()), pg_temp.pushes('c5')),
           (pg_temp.answer('c6') ->> 'outcome', pg_temp.notes_for('c6', pg_temp.tia()), pg_temp.pushes('c6'))$$,
  $$values ('taken_back', 1, 0), ('taken_back', 1, 1)$$,
  'Given an old tech inside quiet hours and a non-urgent job, when the owner takes it back, then the center row is written and no outbox row; for an urgent job, the outbox row is written'
);

select results_eq(
  $$values (pg_temp.answer('c7') ->> 'outcome', (pg_temp.answer('c7') ->> 'tech_notified')::boolean,
            pg_temp.notes('c7'), pg_temp.state('c7'))$$,
  $$values ('taken_back', false, 0, 'new no tech')$$,
  'Given an old tech who turned `job_changed` off, when the owner takes their job back, then it succeeds, no notification is written and the answer says the tech was not notified'
);

select results_eq(
  $$values (pg_temp.answer('c8') ->> 'outcome', (pg_temp.answer('c8') ->> 'tech_notified')::boolean,
            pg_temp.notes('c8'), pg_temp.state('c8'))$$,
  $$values ('taken_back', false, 0, 'new no tech')$$,
  'Given an owner who holds the job themselves, when they take it back, then no notification is written'
);

create temp table c9_anyway as
  select pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'c9', pg_temp.dan(), true) as answer;
select results_eq(
  $$values (pg_temp.answer('c9 busy') ->> 'outcome', pg_temp.answer('c9 busy') -> 'busy_job_ids',
            (select answer ->> 'outcome' from c9_anyway), pg_temp.state('c9'),
            pg_temp.notes_for('c9', pg_temp.ann()))$$,
  $$values ('tech_busy', jsonb_build_array(pg_temp.job('ca')), 'taken_back',
            'accepted ' || pg_temp.dan(), 1)$$,
  'Given a new tech with another taken job at an overlapping time, when the owner reassigns without allowing overlap, then the answer is tech busy with that job''s id and nothing changed; allowing overlap reassigns it'
);

select results_eq(
  $$values (pg_temp.answer('cb max') ->> 'outcome', pg_temp.answer('cb ivy') ->> 'outcome',
            pg_temp.state('cb'), pg_temp.owner_events('cb'), pg_temp.notes('cb'))$$,
  $$values ('bad_tech', 'bad_tech', 'accepted ' || pg_temp.ann(), 0, 0)$$,
  'Given a new tech who is disabled or cannot accept, when the owner reassigns to them, then the answer is a bad tech and nothing changed'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.answer(n) #>> '{job,status}',
           (pg_temp.answer(n) ->> 'tech_notified')::boolean, pg_temp.state(n),
           pg_temp.owner_events(n), pg_temp.notes(n)
      from unnest(array['cc', 'cd']) n order by n$$,
  $$values ('cc', 'unchanged', 'accepted', false, 'accepted ' || pg_temp.ann(), 0, 0),
           ('cd', 'unchanged', 'new', false, 'new no tech', 0, 0)$$,
  'Given a job already held by the asked tech, or already `new` when no tech is asked, when the take-back is sent, then the job comes back unchanged with no event and no notification'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.state(n), pg_temp.owner_events(n), pg_temp.notes(n)
      from unnest(array['ce', 'cf', 'd0', 'd1', 'd2']) n order by n$$,
  $$values ('ce', 'illegal', 'offered no tech', 0, 0),
           ('cf', 'illegal', 'arrived ' || pg_temp.ann(), 0, 0),
           ('d0', 'illegal', 'done ' || pg_temp.ann(), 0, 0),
           ('d1', 'illegal', 'canceled no tech', 0, 0),
           ('d2', 'illegal', 'new no tech', 0, 0)$$,
  'Given an offered, arrived, done or canceled job, or a `new` job with a tech asked, when the owner takes it back, then the answer is illegal and nothing changed'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.state(split_part(n, ' ', 1)),
           pg_temp.owner_events(split_part(n, ' ', 1)), pg_temp.notes(split_part(n, ' ', 1))
      from unnest(array['cf ann', 'd0 ann']) n order by n$$,
  $$values ('cf ann', 'illegal', 'arrived ' || pg_temp.ann(), 0, 0),
           ('d0 ann', 'illegal', 'done ' || pg_temp.ann(), 0, 0)$$,
  'Given an arrived or done job, when the owner asks for the tech who already holds it, then the answer is illegal, not unchanged, and nothing changed'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', (pg_temp.row_of(n)).amount_cents,
           (pg_temp.row_of(n)).tech_share_cents,
           (select count(*)::integer from ledger.entries e where e.job_id = pg_temp.job(n))
      from unnest(array['c1', 'c3']) n order by n$$,
  $$values ('c1', 'taken_back', null::bigint, null::bigint, 0),
           ('c3', 'taken_back', null::bigint, null::bigint, 0)$$,
  'Given a take-back, when it is saved, then no ledger line is written and the job has no amount'
);

select results_eq(
  $$values (pg_temp.answer('c3') ->> 'outcome',
            exists (select 1 from audit.log l
                     where l.table_name = 'jobs.jobs' and l.row_id = pg_temp.job('c3')
                       and l.actor_user_id = pg_temp.olive()
                       and l.before ->> 'status' = 'accepted' and l.before ->> 'tech_id' = pg_temp.ann()::text
                       and l.after ->> 'status' = 'new' and l.after ->> 'tech_id' is null),
            exists (select 1 from audit.log l
                     where l.table_name = 'jobs.jobs' and l.row_id = pg_temp.job('c3')
                       and l.actor_user_id = pg_temp.olive()
                       and l.before ->> 'status' = 'new' and l.before ->> 'tech_id' is null
                       and l.after ->> 'status' = 'accepted' and l.after ->> 'tech_id' = pg_temp.dan()::text))$$,
  $$values ('taken_back', true, true)$$,
  'Given a reassign, when the audit log is read, then it has the job''s tech and status before and after'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('dispatch.take_back_job(uuid,uuid,uuid,boolean)') is null
       or has_function_privilege(r, to_regprocedure('dispatch.take_back_job(uuid,uuid,uuid,boolean)'), 'execute')
          <> (r = 'jovi_api')),
  '{}'::text[],
  'Given `dispatch.take_back_job`, when its grants are checked, then only `jovi_api` can run it'
);

-- Send it again (c1 is under Unassigned since Olive took it back from Ann).

select pg_temp.as_caller(pg_temp.olive());
create temp table c1_sent as
  select coalesce(dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c1'), null) ->> 'outcome', 'null') as outcome;
reset role;
select results_eq(
  $$values (pg_temp.answer('c1') ->> 'outcome' || ' ' || (select outcome from c1_sent)), (pg_temp.offer_answer('c1', pg_temp.ann()))$$,
  $$values ('taken_back sent'), ('open')$$,
  'Given a job the owner took back to Unassigned, when the owner sends it to everyone, then the old tech gets an open offer again'
);

-- Permissions (d3 is Ann's; nobody here may take it back)

select results_eq(
  $$values (pg_temp.take_back(pg_temp.ann(), pg_temp.key_pro(), 'd3') ->> 'error',
            pg_temp.state('d3'), pg_temp.notes('d3'))$$,
  $$values ('42501', 'accepted ' || pg_temp.ann(), 0)$$,
  'Given the tech who holds the job, when they take it back, then it is refused (42501) and the job is unchanged'
);

select results_eq(
  $$values (pg_temp.take_back(pg_temp.bob(), pg_temp.bob_locks(), 'd3') ->> 'outcome',
            pg_temp.state('d3'), pg_temp.notes('d3'), pg_temp.pushes('d3'))$$,
  $$values ('not_found', 'accepted ' || pg_temp.ann(), 0, 0)$$,
  'Given the owner of business B, when they take back a taken job of business A, then the answer is not found and A''s job and tech get nothing'
);

select results_eq(
  $$values (pg_temp.answer('cb bea') ->> 'outcome', pg_temp.state('cb'), pg_temp.notes('cb'))$$,
  $$values ('bad_tech', 'accepted ' || pg_temp.ann(), 0)$$,
  'Given the owner of business A, when they reassign to a tech of business B only, then the answer is a bad tech'
);

select * from finish();
rollback;
