-- B233 acceptance: Undo on the "Job sent" toast pulls the offers or the assignment back.
-- Spec: agent-os/specs/2026-12-18-1600-undo-job-sent
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Ids: people and jobs end in 0002330000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000233' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dan() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.tia() returns uuid language sql immutable as $$ select pg_temp.id('0000a6') $$;
create function pg_temp.ivy() returns uuid language sql immutable as $$ select pg_temp.id('0000a5') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Tia are its techs;
-- Ivy is office staff who only sees jobs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15552332010', now()),
  (pg_temp.ann(), '+15552332011', now()),
  (pg_temp.dan(), '+15552332013', now()),
  (pg_temp.tia(), '+15552332016', now()),
  (pg_temp.ivy(), '+15552332015', now()),
  (pg_temp.bob(), '+15552332020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15552332010', 'Olive'),
  (pg_temp.ann(), '+15552332011', 'Ann'),
  (pg_temp.dan(), '+15552332013', 'Dan'),
  (pg_temp.tia(), '+15552332016', 'Tia'),
  (pg_temp.ivy(), '+15552332015', 'Ivy'),
  (pg_temp.bob(), '+15552332020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000ac'), pg_temp.key_pro(), 'office', 'Office'),
  (pg_temp.id('0000bd'), pg_temp.bob_locks(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('0000ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ac'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.dan(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.tia(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.ivy(), pg_temp.id('0000ac'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15552331111', 'Carla', '1 Main St', 3);

-- Key Pro jobs, written straight in their state.
-- c1 offered (Ann, Dan open; Tia declined) | c2 accepted (Ann) | c3 new | c4 arrived (Ann) |
-- c5 done (Ann) | c6 canceled | c7 offered (Dan open), nobody may pull it back
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, cancel_reason, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'),
         j.status, j.tech, '1 Main St, Austin', false,
         case when j.tech is not null then now() end,
         case when j.status = 'canceled' then 'Customer left' end,
         case when j.status in ('done', 'canceled') then now() end,
         case when j.status in ('done', 'canceled') then pg_temp.olive() end,
         pg_temp.olive()
    from (values
      ('c1', 'offered', null::uuid),
      ('c2', 'accepted', pg_temp.ann()),
      ('c3', 'new', null),
      ('c4', 'arrived', pg_temp.ann()),
      ('c5', 'done', pg_temp.ann()),
      ('c6', 'canceled', null),
      ('c7', 'offered', null)
    ) as j (n, status, tech);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.ann(), pg_temp.olive(), null, null),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.dan(), pg_temp.olive(), null, null),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.tia(), pg_temp.olive(), 'declined', now()),
  (pg_temp.key_pro(), pg_temp.job('c2'), pg_temp.ann(), pg_temp.olive(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('c7'), pg_temp.dan(), pg_temp.olive(), null, null);
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The person runs a dispatch function as the API; a failure answers {error: sqlstate} and rolls
-- back only itself.
create function pg_temp.run(person uuid, statement text, business uuid, n text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    execute statement into answer using business, pg_temp.job(n);
  exception when others then
    answer := jsonb_build_object('error', sqlstate, 'message', sqlerrm);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.pull_back(person uuid, business uuid, n text) returns jsonb
language sql as $$
  select pg_temp.run(person, 'select dispatch.pull_back_job($1, $2)', business, n)
$$;

-- Reads as the database owner.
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
-- Status events written on the job after the fixtures (fixtures write none).
create function pg_temp.events(n text) returns text language sql as $$
  select coalesce(string_agg(from_status || '>' || to_status || ' ' || coalesce(user_id::text, '-'),
                             ', ' order by occurred_at), '')
    from jobs.job_events where job_id = pg_temp.job(n) and from_status is not null
$$;

-- Olive pulls the jobs back. Each answer is kept by name.
create temp table answers (name text primary key, answer jsonb);
insert into answers values
  ('c1', pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c1')),
  ('c2', pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c2')),
  ('c3', pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c3')),
  ('c4', pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c4')),
  ('c5', pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c5')),
  ('c6', pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c6'));
create function pg_temp.answer(name text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = answer.name
$$;

select results_eq(
  $$values (pg_temp.answer('c1') ->> 'outcome', pg_temp.answer('c1') -> 'job' ->> 'status',
            pg_temp.state('c1'), pg_temp.offer_answer('c1', pg_temp.ann()),
            pg_temp.offer_answer('c1', pg_temp.dan()))$$,
  $$values ('pulled_back', 'new', 'new no tech', 'taken', 'taken')$$,
  'Given an offered job with open offers to Ann and Dan, when the owner pulls it back, then the job is new with no tech and both offers answer taken'
);

select is(
  pg_temp.offer_answer('c1', pg_temp.tia()), 'declined',
  'Given an offered job where Tia had declined, when the owner pulls it back, then Tia''s offer still answers declined'
);

select results_eq(
  $$values (pg_temp.events('c1'), pg_temp.notes('c1'),
            (pg_temp.answer('c1') ->> 'tech_notified')::boolean)$$,
  $$values ('offered>new ' || pg_temp.olive(), 0, false)$$,
  'Given an offered job, when the owner pulls it back, then a status event offered -> new with the owner as user is written and no notification is made'
);

select results_eq(
  $$values (pg_temp.run(pg_temp.ann(), 'select dispatch.accept_offer($1, $2)', pg_temp.key_pro(), 'c1') ->> 'outcome',
            pg_temp.state('c1'))$$,
  $$values ('taken', 'new no tech')$$,
  'Given a pulled-back job, when Ann accepts her old offer, then she is told it was taken and the job stays new'
);

select results_eq(
  $$values (pg_temp.run(pg_temp.olive(), 'select dispatch.send_offers($1, $2, null, null)', pg_temp.key_pro(), 'c1') ->> 'outcome',
            pg_temp.offer_answer('c1', pg_temp.ann()), pg_temp.offer_answer('c1', pg_temp.dan()))$$,
  $$values ('sent', 'open', 'open')$$,
  'Given a pulled-back job, when the owner sends it to everyone again, then Ann and Dan get open offers again'
);

select results_eq(
  $$values (pg_temp.answer('c2') ->> 'outcome', pg_temp.state('c2'),
            (pg_temp.answer('c2') ->> 'tech_notified')::boolean, pg_temp.notes_for('c2', pg_temp.ann()))$$,
  $$values ('pulled_back', 'new no tech', true, 1)$$,
  'Given a job Ann accepted, when the owner pulls it back, then the job is new with no tech and Ann gets job_changed (as take back)'
);

select results_eq(
  $$values (pg_temp.answer('c3') ->> 'outcome', pg_temp.answer('c3') -> 'job' ->> 'status',
            (pg_temp.answer('c3') ->> 'tech_notified')::boolean, pg_temp.events('c3'), pg_temp.notes('c3'))$$,
  $$values ('unchanged', 'new', false, '', 0)$$,
  'Given a new job with no tech, when the owner pulls it back, then it answers unchanged and nothing is written'
);

select results_eq(
  $$values (pg_temp.answer('c4') ->> 'outcome', pg_temp.answer('c5') ->> 'outcome',
            pg_temp.answer('c6') ->> 'outcome', pg_temp.state('c4'), pg_temp.state('c5'),
            pg_temp.state('c6'), pg_temp.notes('c4'))$$,
  $$values ('illegal', 'illegal', 'illegal', 'arrived ' || pg_temp.ann(), 'done ' || pg_temp.ann(),
            'canceled no tech', 0)$$,
  'Given an arrived, done or canceled job, when the owner pulls it back, then it answers illegal and nothing changes'
);

select results_eq(
  $$values (pg_temp.pull_back(pg_temp.bob(), pg_temp.bob_locks(), 'c7') ->> 'outcome',
            pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'ff') ->> 'outcome',
            pg_temp.state('c7'), pg_temp.offer_answer('c7', pg_temp.dan()))$$,
  $$values ('not_found', 'not_found', 'offered no tech', 'open')$$,
  'Given a job of another business, or no such job, when the owner pulls it back, then it answers not_found'
);

select results_eq(
  $$values (pg_temp.pull_back(pg_temp.ann(), pg_temp.key_pro(), 'c7') ->> 'error',
            pg_temp.pull_back(pg_temp.ivy(), pg_temp.key_pro(), 'c7') ->> 'error',
            pg_temp.state('c7'), pg_temp.offer_answer('c7', pg_temp.dan()))$$,
  $$values ('42501', '42501', 'offered no tech', 'open')$$,
  'Given a tech or office staff without job.assign, when they pull a job back, then it is refused (insufficient_privilege)'
);

select throws_ok(
  format('update jobs.jobs set status = %L where id = %L', 'new', pg_temp.job('c7')),
  '23514', null,
  'Given the move offered -> new outside jobs.take_back, when it is tried as the database owner, then it is refused'
);

select results_eq(
  $$values (has_function_privilege('jovi_api', 'dispatch.pull_back_job(uuid, uuid)', 'execute'),
            has_function_privilege('authenticated', 'dispatch.pull_back_job(uuid, uuid)', 'execute'),
            has_function_privilege('anon', 'dispatch.pull_back_job(uuid, uuid)', 'execute'),
            has_function_privilege('service_role', 'dispatch.pull_back_job(uuid, uuid)', 'execute'))$$,
  $$values (true, false, false, false)$$,
  'Given the pull-back function, when roles are checked, then only the API may run it'
);

-- The take back and hand back doors still work only for the tech who holds the job.
select results_eq(
  $$values (pg_temp.run(pg_temp.olive(), 'select dispatch.take_back_job($1, $2)', pg_temp.key_pro(), 'c7') ->> 'outcome',
            pg_temp.state('c7'))$$,
  $$values ('illegal', 'offered no tech')$$,
  'Given an offered job, when the owner sends take back (not pull back), then it is still illegal'
);

select results_eq(
  $$values (pg_temp.run(pg_temp.ann(), 'select dispatch.hand_back($1, $2, ''Car broke down'')', pg_temp.key_pro(), 'c7') ->> 'outcome',
            pg_temp.state('c7'))$$,
  $$values ('not_found', 'offered no tech')$$,
  'Given an offered job no one holds, when a tech hands it back, then it answers not_found and the job stays offered'
);

select is(
  pg_temp.pull_back(pg_temp.olive(), pg_temp.key_pro(), 'c3') ->> 'outcome', 'unchanged',
  'Given a pulled-back job, when Undo is sent again, then it answers unchanged'
);

select * from finish();
rollback;
