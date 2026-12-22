-- B256 acceptance: turning a tech off sends their open jobs not yet started (accepted) back to
-- Unassigned; started jobs (on the way, arrived) stay with the tech. Owner decision 2026-12-18.
-- Spec: agent-os/specs/2026-12-18-2100-tech-off-unassign
-- The API calls identity.disable_member as the role jovi_api, with the caller's token claims set.
-- Calls go through a pg_temp helper that catches errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
-- Signals run at commit (B420); this test is one transaction, so they run at once here.
set constraints all immediate;

-- Ids: people and jobs end in 0002560000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000256' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ova() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0000a2') $$;
create function pg_temp.tess() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive and Ova own Key Pro; Dani and Tess are its
-- techs. Bob owns Bob Locks, where Dani is a tech too.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15552562010', now()),
  (pg_temp.ova(), '+15552562011', now()),
  (pg_temp.dani(), '+15552562012', now()),
  (pg_temp.tess(), '+15552562013', now()),
  (pg_temp.bob(), '+15552562020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15552562010', 'Olive'),
  (pg_temp.ova(), '+15552562011', 'Ova'),
  (pg_temp.dani(), '+15552562012', 'Dani'),
  (pg_temp.tess(), '+15552562013', 'Tess'),
  (pg_temp.bob(), '+15552562020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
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
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ova(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.dani(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.tess(), pg_temp.id('0000ae'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true),
  (pg_temp.bob_locks(), pg_temp.dani(), pg_temp.id('0000be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0000e2'), pg_temp.bob_locks(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15552563333', 'Carla', '1 Main St', 3),
  (pg_temp.id('0000f2'), pg_temp.bob_locks(), '+15552563334', 'Cody', '2 Main St', 1);

-- Jobs, written straight in their state. Key Pro: d1 accepted (Dani, by offer) | d2 accepted
-- (Dani, scheduled) | d3 on the way (Dani) | d4 arrived (Dani) | d5 done (Dani) | c1 accepted
-- (Ova). Bob Locks: e1 accepted (Dani).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       scheduled_at, accepted_at, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), j.business, j.customer, j.job_type, j.status, j.tech,
         '1 Main St, Austin', false, j.scheduled_at, now(),
         case when j.status = 'done' then now() end,
         case when j.status = 'done' then j.owner end,
         j.owner
    from (values
      ('d1', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'accepted', pg_temp.dani(), null::timestamptz, pg_temp.olive()),
      ('d2', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'accepted', pg_temp.dani(), '2027-01-05T15:00:00Z', pg_temp.olive()),
      ('d3', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'on_the_way', pg_temp.dani(), null, pg_temp.olive()),
      ('d4', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'arrived', pg_temp.dani(), null, pg_temp.olive()),
      ('d5', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'done', pg_temp.dani(), null, pg_temp.olive()),
      ('c1', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'accepted', pg_temp.ova(), null, pg_temp.olive()),
      ('e1', pg_temp.bob_locks(), pg_temp.id('0000f2'), pg_temp.id('0000e2'), 'accepted', pg_temp.dani(), null, pg_temp.bob())
    ) as j (n, business, customer, job_type, status, tech, scheduled_at, owner);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('d1'), pg_temp.dani(), pg_temp.olive(), 'accepted', now());
grant usage on schema extensions to jovi_api;

-- Runs disable_member as the API for one caller; a failure answers {error: sqlstate} and rolls
-- back only itself.
create function pg_temp.turn_off(person uuid, business uuid, member uuid) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute 'select identity.disable_member($1, $2)' into answer using business, member;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- Reads as the database owner.
create function pg_temp.state(n text) returns text language sql as $$
  select status || ' ' || coalesce(tech_id::text, 'no tech') || ' ' || (accepted_at is not null)::text
    from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.states() returns text language sql as $$
  select string_agg(n || ' ' || pg_temp.state(n), ', ' order by n)
    from unnest(array['d1', 'd2', 'd3', 'd4', 'd5', 'e1', 'c1']) n
$$;
create function pg_temp.events(n text) returns text language sql as $$
  select coalesce(string_agg(e.from_status || '>' || e.to_status || ' ' || (e.user_id = pg_temp.olive())::text,
                             ', ' order by e.occurred_at), 'none')
    from jobs.job_events e where e.job_id = pg_temp.job(n) and e.from_status is not null
$$;

-- Every call is kept by name, with every job's state right after it.
create temp table answers (name text primary key, answer jsonb, states text);
create function pg_temp.keep(name text, answer jsonb) returns void language sql as $$
  insert into answers values (name, answer, pg_temp.states())
$$;
create function pg_temp.answer(name text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = answer.name
$$;
create function pg_temp.states_after(name text) returns text language sql as $$
  select a.states from answers a where a.name = states_after.name
$$;

select pg_temp.keep('before', null);
select pg_temp.keep('tess', pg_temp.turn_off(pg_temp.tess(), pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('bob', pg_temp.turn_off(pg_temp.bob(), pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('ova', pg_temp.turn_off(pg_temp.olive(), pg_temp.key_pro(), pg_temp.ova()));
-- The board signal row is gone before the turn off, so a new one shows the board moved.
delete from jobs.board_changes where business_id in (pg_temp.key_pro(), pg_temp.bob_locks());
select pg_temp.keep('dani', pg_temp.turn_off(pg_temp.olive(), pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('again', pg_temp.turn_off(pg_temp.olive(), pg_temp.key_pro(), pg_temp.dani()));

-- Turn off

select results_eq(
  $$select n, pg_temp.state(n) from unnest(array['d1', 'd2']) n order by n$$,
  $$values ('d1', 'new no tech false'), ('d2', 'new no tech false')$$,
  'Given Dani holds an accepted job and a scheduled accepted job, when the owner turns Dani off, then both are new with no tech and no accepted time'
);

select results_eq(
  $$select n, pg_temp.state(n) from unnest(array['d3', 'd4']) n order by n$$,
  $$values ('d3', 'on_the_way ' || pg_temp.dani() || ' true'), ('d4', 'arrived ' || pg_temp.dani() || ' true')$$,
  'Given Dani holds an on the way job and an arrived job, when the owner turns Dani off, then both stay with Dani at their status'
);

select is(
  pg_temp.state('d5'), 'done ' || pg_temp.dani() || ' true',
  'Given Dani holds a done job, when the owner turns Dani off, then it stays with Dani'
);

select is(
  (select answer from dispatch.job_offers where job_id = pg_temp.job('d1') and tech_id = pg_temp.dani()),
  'taken',
  'Given Dani''s accepted offer on a job that goes back, when the owner turns Dani off, then that offer reads taken'
);

select results_eq(
  $$select n, pg_temp.events(n) from unnest(array['d1', 'd2']) n order by n$$,
  $$values ('d1', 'accepted>new true'), ('d2', 'accepted>new true')$$,
  'Given a job goes back, when the owner turns Dani off, then its history gains accepted to new by the owner'
);

select results_eq(
  $$values ((select count(*)::integer from messaging.notifications where user_id = pg_temp.dani()),
            (select count(*)::integer from platform.outbox
              where name = 'NotificationSaved' and payload ->> 'userId' = pg_temp.dani()::text))$$,
  $$values (0, 0)$$,
  'Given a job goes back, when the owner turns Dani off, then Dani gets no notification and no push'
);

select results_eq(
  $$select b.business_id from jobs.board_changes b
     where b.business_id in (pg_temp.key_pro(), pg_temp.bob_locks())$$,
  $$values (pg_temp.key_pro())$$,
  'Given a job goes back, when the owner turns Dani off, then the business''s board signal moves'
);

select is(
  pg_temp.state('e1'), 'accepted ' || pg_temp.dani() || ' true',
  'Given Dani also holds an accepted job in another business, when the owner of A turns Dani off, then that job stays with Dani'
);

select results_eq(
  $$values (pg_temp.answer('again') ->> 'outcome', pg_temp.states_after('again') = pg_temp.states_after('dani'),
            pg_temp.events('d1'))$$,
  $$values ('disabled', true, 'accepted>new true')$$,
  'Given Dani is already off, when the owner turns Dani off again, then the answer is disabled and no other job changes'
);

-- Permissions

select results_eq(
  $$values (pg_temp.answer('tess') ->> 'error', pg_temp.states_after('tess') = pg_temp.states_after('before'))$$,
  $$values ('42501', true)$$,
  'Given a tech of the business, when they try to turn Dani off, then the database rejects it and Dani''s jobs stay'
);

select results_eq(
  $$values (pg_temp.answer('bob') ->> 'error', pg_temp.states_after('bob') = pg_temp.states_after('before'))$$,
  $$values ('42501', true)$$,
  'Given the owner of B, when they try to turn off Dani of A, then the database rejects it and Dani''s jobs stay'
);

select results_eq(
  $$values (pg_temp.answer('ova') ->> 'outcome', pg_temp.state('c1'))$$,
  $$values ('protected_member', 'accepted ' || pg_temp.ova() || ' true')$$,
  'Given the owner turns off another owner, when the answer is protected_member, then that owner''s jobs stay'
);

-- The door is for identity.disable_member only.
select ok(
  not has_function_privilege('jovi_api', 'dispatch.unassign_not_started(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'dispatch.unassign_not_started(uuid, uuid)', 'execute'),
  'Given the API role or a signed in person, when they call dispatch.unassign_not_started, then they may not'
);

select * from finish();
rollback;
