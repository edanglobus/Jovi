-- B234 acceptance: the owner takes back or reassigns a job at any open status, Arrived included;
-- the tech on the job is told, and the new tech too on a reassign and a direct assign (Edan #333).
-- Spec: agent-os/specs/2026-12-18-1800-take-back-any-status
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Ids: people and jobs end in 0002340000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000234' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dan() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.tia() returns uuid language sql immutable as $$ select pg_temp.id('0000a6') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0000a7') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.bea() returns uuid language sql immutable as $$ select pg_temp.id('0000b1') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan, Tia (quiet hours now)
-- and Sam (job_changed off) are its techs. Bob owns Bob Locks; Bea is its tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15552342010', now()),
  (pg_temp.ann(), '+15552342011', now()),
  (pg_temp.dan(), '+15552342013', now()),
  (pg_temp.tia(), '+15552342016', now()),
  (pg_temp.sam(), '+15552342017', now()),
  (pg_temp.bob(), '+15552342020', now()),
  (pg_temp.bea(), '+15552342021', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15552342010', 'Olive'),
  (pg_temp.ann(), '+15552342011', 'Ann'),
  (pg_temp.dan(), '+15552342013', 'Dan'),
  (pg_temp.tia(), '+15552342016', 'Tia'),
  (pg_temp.sam(), '+15552342017', 'Sam'),
  (pg_temp.bob(), '+15552342020', 'Bob'),
  (pg_temp.bea(), '+15552342021', 'Bea');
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
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.dan(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.tia(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0000ae'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true),
  (pg_temp.bob_locks(), pg_temp.bea(), pg_temp.id('0000be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15552343333', 'Carla', '1 Main St', 12);

-- Key Pro jobs, written straight in their state.
-- Take back: a1 arrived (Ann, by offer) | a2 arrived (Ann), to Dan | a3 arrived (Ann), asked for
-- Ann | a4 accepted (Ann), to Dan | a5 accepted (Ann) | a6 accepted (Ann), to Olive | a7 accepted
-- (Ann), to Sam | a8 accepted (Ann), to Tia | a9 accepted (Ann), to Bea | aa arrived (Ann), Ann
-- hands it back | ab arrived (Ann), pulled back | ac arrived (Ann), moved by hand | ad arrived
-- (Ann), nobody may take it back | ae offered | af done (Ann) | b0 canceled | b9 new, Dan asked
-- Assign: b1 new, to Dan | b2 offered (Dan, Tia open), to Ann | b3 new, to Olive | b4 new, to
-- Sam | b5 new 2027-01-05 15:10, to Dan (busy with b6 at 15:00) | b7 accepted (Ann), to Dan |
-- b8 new, to Bea
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       scheduled_at, accepted_at, cancel_reason, closed_at, closed_by, created_by)
  select pg_temp.job(j.n), pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'),
         j.status, j.tech, '1 Main St, Austin', false, j.scheduled_at,
         case when j.tech is not null then now() end,
         case when j.status = 'canceled' then 'Customer left' end,
         case when j.status in ('done', 'canceled') then now() end,
         case when j.status in ('done', 'canceled') then pg_temp.olive() end,
         pg_temp.olive()
    from (values
      ('a1', 'arrived', pg_temp.ann(), null::timestamptz),
      ('a2', 'arrived', pg_temp.ann(), null),
      ('a3', 'arrived', pg_temp.ann(), null),
      ('a4', 'accepted', pg_temp.ann(), null),
      ('a5', 'accepted', pg_temp.ann(), null),
      ('a6', 'accepted', pg_temp.ann(), null),
      ('a7', 'accepted', pg_temp.ann(), null),
      ('a8', 'accepted', pg_temp.ann(), null),
      ('a9', 'accepted', pg_temp.ann(), null),
      ('aa', 'arrived', pg_temp.ann(), null),
      ('ab', 'arrived', pg_temp.ann(), null),
      ('ac', 'arrived', pg_temp.ann(), null),
      ('ad', 'arrived', pg_temp.ann(), null),
      ('ae', 'offered', null, null),
      ('af', 'done', pg_temp.ann(), null),
      ('b0', 'canceled', null, null),
      ('b9', 'new', null, null),
      ('b1', 'new', null, null),
      ('b2', 'offered', null, null),
      ('b3', 'new', null, null),
      ('b4', 'new', null, null),
      ('b5', 'new', null, '2027-01-05T15:10:00Z'),
      ('b6', 'accepted', pg_temp.dan(), '2027-01-05T15:00:00Z'),
      ('b7', 'accepted', pg_temp.ann(), null),
      ('b8', 'new', null, null)
    ) as j (n, status, tech, scheduled_at);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('a1'), pg_temp.ann(), pg_temp.olive(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('b2'), pg_temp.dan(), pg_temp.olive(), null, null),
  (pg_temp.key_pro(), pg_temp.job('b2'), pg_temp.tia(), pg_temp.olive(), null, null);
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.key_pro(), pg_temp.sam(), 'job_changed', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.key_pro(), pg_temp.tia(),
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);
grant usage on schema extensions to jovi_api;

-- Runs a statement as the API for one caller, like the API's transaction does; a failure answers
-- {error: sqlstate} and rolls back only itself.
create function pg_temp.run(person uuid, statement text, business uuid, n text, tech uuid default null)
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute statement into answer using business, pg_temp.job(n), tech;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;
-- Overlap is allowed (untimed jobs overlap each other; busy is B109's test) unless asked.
create function pg_temp.take_back(person uuid, business uuid, n text, tech uuid default null) returns jsonb
language sql as $$
  select pg_temp.run(person, 'select dispatch.take_back_job($1, $2, $3, true)', business, n, tech)
$$;
create function pg_temp.assign(person uuid, n text, tech uuid, allow_overlap boolean default true)
returns jsonb language sql as $$
  select pg_temp.run(person, format('select dispatch.assign_job($1, $2, $3, %L)', allow_overlap),
                     pg_temp.key_pro(), n, tech)
$$;

-- Reads as the database owner.
create function pg_temp.state(n text) returns text language sql as $$
  select status || ' ' || coalesce(tech_id::text, 'no tech') || ' ' || (accepted_at is not null)::text
    from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.notes(n text) returns integer language sql as $$
  select count(*)::integer from messaging.notifications where job_id = pg_temp.job(n)
$$;
create function pg_temp.notes_for(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and user_id = person and category = 'job_changed'
$$;
create function pg_temp.pushes_for(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(n)::text
     and payload ->> 'userId' = person::text and payload ->> 'category' = 'job_changed'
$$;
create function pg_temp.events(n text) returns text language sql as $$
  select coalesce(string_agg(e.from_status || '>' || e.to_status || ' ' || (e.user_id = pg_temp.olive())::text,
                             ', ' order by e.occurred_at), 'none')
    from jobs.job_events e where e.job_id = pg_temp.job(n) and e.from_status is not null
$$;

-- Olive takes the jobs back, reassigns or assigns them. Each answer is kept by name.
create temp table answers (name text primary key, answer jsonb);
insert into answers values
  ('a1', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a1')),
  ('a2', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a2', pg_temp.dan())),
  ('a3', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a3', pg_temp.ann())),
  ('a4', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a4', pg_temp.dan())),
  ('a5', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a5')),
  ('a6', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a6', pg_temp.olive())),
  ('a7', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a7', pg_temp.sam())),
  ('a8', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a8', pg_temp.tia())),
  ('a9', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'a9', pg_temp.bea())),
  ('aa', pg_temp.run(pg_temp.ann(), 'select dispatch.hand_back($1, $2, ''Too far'')', pg_temp.key_pro(), 'aa')),
  ('ab', pg_temp.run(pg_temp.olive(), 'select dispatch.pull_back_job($1, $2)', pg_temp.key_pro(), 'ab')),
  ('ad ann', pg_temp.take_back(pg_temp.ann(), pg_temp.key_pro(), 'ad')),
  ('ad bob', pg_temp.take_back(pg_temp.bob(), pg_temp.bob_locks(), 'ad')),
  ('ae', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'ae')),
  ('af', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'af')),
  ('b0', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'b0')),
  ('b9', pg_temp.take_back(pg_temp.olive(), pg_temp.key_pro(), 'b9', pg_temp.dan())),
  ('b1', pg_temp.assign(pg_temp.olive(), 'b1', pg_temp.dan())),
  ('b2', pg_temp.assign(pg_temp.olive(), 'b2', pg_temp.ann())),
  ('b3', pg_temp.assign(pg_temp.olive(), 'b3', pg_temp.olive())),
  ('b4', pg_temp.assign(pg_temp.olive(), 'b4', pg_temp.sam())),
  ('b5', pg_temp.assign(pg_temp.olive(), 'b5', pg_temp.dan(), false)),
  ('b7', pg_temp.assign(pg_temp.olive(), 'b7', pg_temp.dan())),
  ('b8', pg_temp.assign(pg_temp.olive(), 'b8', pg_temp.bea()));
create function pg_temp.answer(name text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = answer.name
$$;
create function pg_temp.told(name text, key text) returns boolean language sql as $$
  select (pg_temp.answer(name) ->> key)::boolean
$$;

-- Database: take back at any open status

select results_eq(
  $$values (pg_temp.answer('a1') ->> 'outcome', pg_temp.answer('a1') #>> '{job,status}',
            pg_temp.state('a1'), pg_temp.events('a1'),
            (select answer from dispatch.job_offers where job_id = pg_temp.job('a1') and tech_id = pg_temp.ann()))$$,
  $$values ('taken_back', 'new', 'new no tech false', 'arrived>new true', 'taken')$$,
  'Given an arrived job, when the owner takes it back with no tech, then it is `new` with no tech and no `accepted_at`, with one event arrived -> new by the owner, and the old tech''s accepted offer answers `taken`'
);

select results_eq(
  $$values (pg_temp.answer('a2') ->> 'outcome', pg_temp.state('a2'), pg_temp.events('a2'))$$,
  $$values ('taken_back', 'accepted ' || pg_temp.dan() || ' true', 'arrived>new true, new>accepted true')$$,
  'Given an arrived job, when the owner reassigns it to another tech, then it is `accepted` with the new tech, with one event to `new` and one from `new` to `accepted`, both by the owner'
);

select results_eq(
  $$select n, pg_temp.told(n, 'tech_notified'), pg_temp.notes_for(n, pg_temp.ann()), pg_temp.pushes_for(n, pg_temp.ann())
      from unnest(array['a1', 'a2']) n order by n$$,
  $$values ('a1', true, 1, 1), ('a2', true, 1, 1)$$,
  'Given an arrived job, when the owner takes it back or reassigns it, then the old tech gets one `job_changed` notification and one `NotificationSaved` outbox row'
);

select results_eq(
  $$values (pg_temp.answer('a3') ->> 'outcome', pg_temp.told('a3', 'tech_notified'),
            pg_temp.told('a3', 'new_tech_notified'), pg_temp.state('a3'), pg_temp.events('a3'), pg_temp.notes('a3'))$$,
  $$values ('unchanged', false, false, 'arrived ' || pg_temp.ann() || ' true', 'none', 0)$$,
  'Given an arrived job, when the owner asks for the tech who already holds it, then it comes back unchanged with no event and no notification'
);

select results_eq(
  $$values (pg_temp.answer('a4') ->> 'outcome', pg_temp.told('a4', 'tech_notified'), pg_temp.told('a4', 'new_tech_notified'),
            pg_temp.notes_for('a4', pg_temp.dan()), pg_temp.pushes_for('a4', pg_temp.dan()),
            pg_temp.notes_for('a2', pg_temp.dan()), pg_temp.told('a2', 'new_tech_notified'))$$,
  $$values ('taken_back', true, true, 1, 1, 1, true)$$,
  'Given a taken job, when the owner reassigns it to another tech, then the new tech gets one `job_changed` notification and one outbox row, and the answer says both techs were told'
);

select results_eq(
  $$values (pg_temp.answer('a5') ->> 'outcome', pg_temp.told('a5', 'tech_notified'),
            pg_temp.told('a5', 'new_tech_notified'), pg_temp.notes('a5'))$$,
  $$values ('taken_back', true, false, 1)$$,
  'Given a taken job, when the owner takes it back to Unassigned, then the answer says no new tech was told'
);

select results_eq(
  $$values (pg_temp.answer('a6') ->> 'outcome', pg_temp.told('a6', 'new_tech_notified'),
            pg_temp.notes_for('a6', pg_temp.olive()), pg_temp.state('a6'))$$,
  $$values ('taken_back', false, 0, 'accepted ' || pg_temp.olive() || ' true')$$,
  'Given a taken job, when the owner reassigns it to themselves, then no notification is written for the owner'
);

select results_eq(
  $$values (pg_temp.answer('a7') ->> 'outcome', pg_temp.told('a7', 'new_tech_notified'),
            pg_temp.notes_for('a7', pg_temp.sam()), pg_temp.state('a7'))$$,
  $$values ('taken_back', false, 0, 'accepted ' || pg_temp.sam() || ' true')$$,
  'Given a new tech who turned `job_changed` off, when the owner reassigns to them, then it succeeds, they get no notification and the answer says the new tech was not told'
);

select results_eq(
  $$values (pg_temp.answer('a8') ->> 'outcome', pg_temp.notes_for('a8', pg_temp.tia()), pg_temp.pushes_for('a8', pg_temp.tia()))$$,
  $$values ('taken_back', 1, 0)$$,
  'Given a new tech inside quiet hours and a non-urgent job, when the owner reassigns to them, then the center row is written and no outbox row'
);

-- Database: direct assign

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.told(n, 'tech_notified'),
           pg_temp.notes_for(n, t), pg_temp.pushes_for(n, t), pg_temp.notes(n)
      from (values ('b1', pg_temp.dan()), ('b2', pg_temp.ann())) v(n, t) order by n$$,
  $$values ('b1', 'assigned', true, 1, 1, 1), ('b2', 'assigned', true, 1, 1, 1)$$,
  'Given a new or offered job, when the owner assigns it directly to a tech, then that tech gets one `job_changed` notification and one outbox row, and the answer says the tech was told'
);

select results_eq(
  $$values (pg_temp.answer('b3') ->> 'outcome', pg_temp.told('b3', 'tech_notified'), pg_temp.notes('b3'))$$,
  $$values ('assigned', false, 0)$$,
  'Given a new job, when the owner assigns it to themselves ("I''ll take it"), then no notification is written and the answer says no tech was told'
);

select results_eq(
  $$values (pg_temp.answer('b4') ->> 'outcome', pg_temp.told('b4', 'tech_notified'), pg_temp.notes('b4'), pg_temp.state('b4'))$$,
  $$values ('assigned', false, 0, 'accepted ' || pg_temp.sam() || ' true')$$,
  'Given a tech who turned `job_changed` off, when the owner assigns a job to them, then it is assigned, no notification is written and the answer says the tech was not told'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.notes(n)
      from unnest(array['b5', 'b7']) n order by n$$,
  $$values ('b5', 'tech_busy', 0), ('b7', 'not_open', 0)$$,
  'Given a direct assign refused as busy, bad tech or not open, when it is answered, then no notification is written'
);

-- Database: what stays refused

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.state(n), pg_temp.events(n), pg_temp.notes(n)
      from unnest(array['ae', 'af', 'b0', 'b9']) n order by n$$,
  $$values ('ae', 'illegal', 'offered no tech false', 'none', 0),
           ('af', 'illegal', 'done ' || pg_temp.ann() || ' true', 'none', 0),
           ('b0', 'illegal', 'canceled no tech false', 'none', 0),
           ('b9', 'illegal', 'new no tech false', 'none', 0)$$,
  'Given an offered, done or canceled job, or a `new` job with a tech asked, when the owner takes it back, then the answer is illegal and nothing changed (B109, still)'
);

select results_eq(
  $$values (pg_temp.answer('aa') ->> 'outcome', pg_temp.state('aa'))$$,
  $$values ('illegal', 'arrived ' || pg_temp.ann() || ' true')$$,
  'Given an arrived job, when its tech hands it back, then it is still refused (B115 unchanged)'
);

select results_eq(
  $$values (pg_temp.answer('ab') ->> 'outcome', pg_temp.state('ab'), pg_temp.notes('ab'))$$,
  $$values ('illegal', 'arrived ' || pg_temp.ann() || ' true', 0)$$,
  'Given an arrived job, when the owner pulls it back, then the answer is still illegal (B233 unchanged)'
);

select throws_ok(
  format('update jobs.jobs set status = ''new'', tech_id = null where id = %L', pg_temp.job('ac')),
  '23514',
  null,
  'Given the move arrived -> new outside `jobs.take_back`, when it is tried as the database owner, then it is refused'
);

-- Permissions

select results_eq(
  $$values (pg_temp.answer('ad ann') ->> 'error', pg_temp.state('ad'), pg_temp.notes('ad'))$$,
  $$values ('42501', 'arrived ' || pg_temp.ann() || ' true', 0)$$,
  'Given the tech who holds an arrived job, when they take it back, then it is refused (42501) and the job is unchanged'
);

select results_eq(
  $$values (pg_temp.answer('ad bob') ->> 'outcome', pg_temp.state('ad'), pg_temp.notes('ad'), pg_temp.pushes_for('ad', pg_temp.ann()))$$,
  $$values ('not_found', 'arrived ' || pg_temp.ann() || ' true', 0, 0)$$,
  'Given the owner of business B, when they take back an arrived job of business A, then the answer is not found and A''s job and techs get nothing'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', pg_temp.notes(n)
      from unnest(array['a9', 'b8']) n order by n$$,
  $$values ('a9', 'bad_tech', 0), ('b8', 'bad_tech', 0)$$,
  'Given a tech of business B only, when the owner of A assigns or reassigns to them, then the answer is a bad tech and no one is told'
);

select * from finish();
rollback;
