-- B499 acceptance (d): who is free at a time, before the job exists.
-- Spec: agent-os/specs/2026-12-23-2115-who-is-free-later
-- Names the builder must match: dispatch.techs_free_at(business, starts, minutes) answers a jsonb array
-- sorted by tech_id, each with tech_id, is_free, free_until and takes_offers.
-- The API calls it as the role jovi_api with the caller's claims.
-- Days are in January 2031 in New York (UTC-5, no clock needed). 2:00 PM NY = 19:00Z.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000499' || lpad(s, 6, '0'))::uuid
$$;

-- Olive owns Key Pro (New York) and takes jobs too. Mike, Dani, Ann and Sara are its techs; Zed was one
-- and is turned off; Dex only holds job.assign (no job.view_all, no job.accept).
-- Bob owns Bob Locks (Chicago), where Bo and Mike are techs.
create temp table people (name text primary key, id uuid, phone text);
insert into people values
  ('olive', pg_temp.id('a0'), '+15550049910'), ('mike', pg_temp.id('a1'), '+15550049911'),
  ('dani', pg_temp.id('a2'), '+15550049912'), ('ann', pg_temp.id('a3'), '+15550049913'),
  ('sara', pg_temp.id('a4'), '+15550049914'), ('zed', pg_temp.id('a5'), '+15550049915'),
  ('dex', pg_temp.id('a6'), '+15550049916'), ('bob', pg_temp.id('b0'), '+15550049920'),
  ('bo', pg_temp.id('b1'), '+15550049921');
grant select on people to public;
create function pg_temp.who(person text) returns uuid language sql stable as $$
  select p.id from people p where p.name = person
$$;

insert into auth.users (id, phone, phone_confirmed_at) select id, phone, now() from people;
insert into identity.users (id, phone, name) select id, phone, initcap(name) from people;
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('b'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('a'), 'technician', 'Technician'),
  (pg_temp.id('af'), pg_temp.id('a'), 'dispatcher', 'Dispatcher'),
  (pg_temp.id('bd'), pg_temp.id('b'), 'owner', 'Owner'),
  (pg_temp.id('be'), pg_temp.id('b'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('a'), pg_temp.id('ae'), k from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.id('a'), pg_temp.id('af'), 'job.assign'
  union all
  select pg_temp.id('b'), pg_temp.id('be'), k from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id('a'), pg_temp.who(m.name), pg_temp.id(m.role), m.name <> 'zed'
    from (values ('olive', 'ad'), ('mike', 'ae'), ('dani', 'ae'), ('ann', 'ae'), ('sara', 'ae'), ('zed', 'ae'),
                 ('dex', 'af')) m (name, role)
  union all
  select pg_temp.id('b'), pg_temp.who(m.name), pg_temp.id(m.role), true
    from (values ('bob', 'bd'), ('bo', 'be'), ('mike', 'be')) m (name, role);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e2'), pg_temp.id('b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f1'), pg_temp.id('a'), '+15551114990', 'Carla', '1 Main St', 9),
  (pg_temp.id('f2'), pg_temp.id('b'), '+15551114991', null, null, 2);

-- A job of 60 minutes unless told: short id, status, tech, start.
create function pg_temp.add_job(n text, status text, tech text, starts timestamptz, length integer default 60,
                                shop text default 'a') returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id, duration_minutes)
  values (pg_temp.id(n), pg_temp.id(shop), pg_temp.id(case shop when 'a' then 'f1' else 'f2' end),
          pg_temp.id(case shop when 'a' then 'e1' else 'e2' end), '1 Main St',
          pg_temp.who(case shop when 'a' then 'olive' else 'bob' end), '2031-01-01 12:00Z', starts, status,
          pg_temp.who(tech), length)
$$;

-- Monday 2031-01-06. Mike 2:00-3:00 PM and 6:00 PM. Dani 5:15 PM. Ann 8:00 PM, already the 7th in UTC.
-- Sara 12:30 AM on the 7th: the next day in New York, the same UTC day as Ann's.
select pg_temp.add_job('c1', 'accepted', 'mike', '2031-01-06 19:00Z');
select pg_temp.add_job('c2', 'accepted', 'mike', '2031-01-06 23:00Z');
select pg_temp.add_job('c3', 'accepted', 'dani', '2031-01-06 22:15Z');
select pg_temp.add_job('c4', 'accepted', 'ann', '2031-01-07 01:00Z');
select pg_temp.add_job('c5', 'accepted', 'sara', '2031-01-07 05:30Z');
-- Wednesday 2031-01-08 at 2:00 PM: an offered, a done, a canceled and a deleted job; Mike's is taken.
select pg_temp.add_job('d1', 'offered', 'dani', '2031-01-08 19:00Z');
select pg_temp.add_job('d2', 'accepted', 'ann', '2031-01-08 19:00Z');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.id('d2');
update jobs.jobs set status = 'arrived' where id = pg_temp.id('d2');
update jobs.jobs set status = 'done', amount_cents = 18000, payment_method = 'cash', paid_to = 'tech',
       tech_percent = 40, tech_share_cents = 7200, business_share_cents = 10800,
       closed_at = scheduled_at, closed_by = tech_id
 where id = pg_temp.id('d2');
select pg_temp.add_job('d3', 'accepted', 'sara', '2031-01-08 19:00Z');
update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = pg_temp.who('olive'),
       cancel_reason = 'Customer called off'
 where id = pg_temp.id('d3');
select pg_temp.add_job('d4', 'accepted', 'sara', '2031-01-08 19:00Z');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('d4');
select pg_temp.add_job('d5', 'accepted', 'mike', '2031-01-08 19:00Z');
-- Thursday 2031-01-09, 11:30 PM to 12:30 AM: Ann.
select pg_temp.add_job('d6', 'accepted', 'ann', '2031-01-10 04:30Z');
-- Tuesday 2031-01-14 at 2:00 PM: Mike and Bo hold jobs in Bob Locks; Dani holds one in Key Pro.
select pg_temp.add_job('b5', 'accepted', 'mike', '2031-01-14 19:00Z', 60, 'b');
select pg_temp.add_job('b6', 'accepted', 'bo', '2031-01-14 19:00Z', 60, 'b');
select pg_temp.add_job('d7', 'accepted', 'dani', '2031-01-14 19:00Z');
select pg_temp.add_job('d8', 'new', null, '2031-01-14 19:00Z');
-- Saved jobs with no tech, to ask getFreeTechs about: they make nobody busy.
create temp table saved (id uuid primary key, starts timestamptz, minutes integer);
insert into saved values
  (pg_temp.id('9001'), '2031-01-06 18:00Z', 60), (pg_temp.id('9002'), '2031-01-06 18:00Z', 90),
  (pg_temp.id('9003'), '2031-01-06 19:30Z', 60), (pg_temp.id('9004'), '2031-01-06 20:00Z', 30),
  (pg_temp.id('9005'), '2031-01-06 22:00Z', 240), (pg_temp.id('9006'), '2031-01-07 01:00Z', 60),
  (pg_temp.id('9007'), '2031-01-07 05:00Z', 15), (pg_temp.id('9008'), '2031-01-08 19:00Z', 60),
  (pg_temp.id('9009'), '2031-01-10 05:00Z', 60);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at, duration_minutes)
  select s.id, pg_temp.id('a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St', pg_temp.who('olive'), s.starts,
         s.minutes
    from saved s;
grant select on saved to public;

-- Sara turned offers off, Dani turned them on again, the others never chose.
insert into dispatch.availability (business_id, tech_id, available) values
  (pg_temp.id('a'), pg_temp.who('sara'), false), (pg_temp.id('a'), pg_temp.who('dani'), true);

grant usage on schema extensions to jovi_api;

-- The token's own list of rights says job.assign for everyone: only the live rights may count.
create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.who(person), 'role', 'authenticated',
    'business_id', pg_temp.id('a'), 'permissions', json_build_array('job.assign', 'job.view_all'))::text, true);
  execute 'set local role jovi_api';
end
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;
-- Asks and keeps the answer; a failure is kept as {error: sqlstate}, so each test fails on its own.
create function pg_temp.ask(name text, starts timestamptz, minutes integer, shop text default 'a') returns void language plpgsql as $$
declare
  answer jsonb;
begin
  begin
    execute 'select dispatch.techs_free_at($1, $2, $3)' into answer using pg_temp.id(shop), starts, minutes;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  insert into answers values (name, answer);
end
$$;
-- One field of each tech, by name: "ann:true,dani:null". An error is said as it is.
create function pg_temp.said(name text, key text, only_who text[] default null) returns text language sql as $$
  select case when jsonb_typeof(a.answer) <> 'array' then a.answer::text else (
           select string_agg(coalesce(p.name, t ->> 'tech_id') || ':'
                    || case when not t ? key then 'missing' else coalesce(t ->> key, 'null') end, ',' order by p.name)
             from jsonb_array_elements(a.answer) t
             left join people p on p.id = (t ->> 'tech_id')::uuid
            where only_who is null or p.name = any (only_who)) end
    from answers a where a.name = said.name
$$;
-- A tech's free_until in UTC.
create function pg_temp.until(name text, person text) returns text language sql as $$
  select case when jsonb_typeof(a.answer) <> 'array' then a.answer::text else (
           select coalesce(to_char((t ->> 'free_until')::timestamptz at time zone 'UTC', 'MM-DD HH24:MI'), 'null')
             from jsonb_array_elements(a.answer) t
            where (t ->> 'tech_id')::uuid = pg_temp.who(person) and t ? 'free_until') end
    from answers a where a.name = until.name
$$;

select pg_temp.as_caller('olive');
select pg_temp.ask('mon 2:30', '2031-01-06 19:30Z', 60);
select pg_temp.ask('mon 3:00', '2031-01-06 20:00Z', 60);
select pg_temp.ask('mon 1:00 for 60', '2031-01-06 18:00Z', 60);
select pg_temp.ask('mon 1:00 for 90', '2031-01-06 18:00Z', 90);
select pg_temp.ask('wed 2:00', '2031-01-08 19:00Z', 60);
select pg_temp.ask('midnight', '2031-01-10 05:00Z', 60);
select pg_temp.ask('tue 2:00', '2031-01-14 19:00Z', 60);
select pg_temp.ask('olive in b', '2031-01-14 19:00Z', 60, 'b');
select pg_temp.ask('saved ' || right(s.id::text, 4), s.starts, s.minutes) from saved s;
create temp table saved_answers as
  select 'saved ' || right(s.id::text, 4) as name, jobs.free_techs(pg_temp.id('a'), s.id) as answer from saved s;
create temp table assigned as
  select dispatch.assign_job(pg_temp.id('a'), pg_temp.id('d8'), pg_temp.who('mike'), false) as answer;
select pg_temp.as_caller('dex');
select pg_temp.ask('dex', '2031-01-06 19:30Z', 60);
reset role;
-- Dex loses job.assign; the token still says it.
delete from identity.role_permissions where role_id = pg_temp.id('af') and permission_key = 'job.assign';
select pg_temp.as_caller('dex');
select pg_temp.ask('dex after', '2031-01-06 19:30Z', 60);
reset role;

-- The read

select is(
  pg_temp.said('mon 2:30', 'is_free', array['mike', 'dani']),
  'dani:true,mike:false',
  'Given Mike with a taken job from 2:00 to 3:00 PM, when a 2:30 PM time of 60 minutes is asked, then Mike is not free and Dani is'
);
select is(
  array[pg_temp.said('mon 3:00', 'is_free', array['mike']), pg_temp.said('mon 1:00 for 60', 'is_free', array['mike']),
        pg_temp.said('mon 1:00 for 90', 'is_free', array['mike'])],
  array['mike:true', 'mike:true', 'mike:false'],
  'Given that job, when 3:00 PM is asked, or 1:00 PM for 60 minutes, then Mike is free; 1:00 PM for 90 minutes, then he is not'
);
select is(
  pg_temp.said('wed 2:00', 'is_free'),
  'ann:true,dani:true,mike:false,sara:true',
  'Given a tech''s jobs that are offered, done, canceled or deleted at that time, then the tech is free'
);
select is(
  pg_temp.said('midnight', 'is_free'),
  'ann:false,dani:true,mike:true,sara:true',
  'Given a job from 11:30 PM to 12:30 AM, when midnight is asked, then its tech is not free'
);
select is(
  array[pg_temp.until('mon 2:30', 'dani'), pg_temp.until('mon 2:30', 'ann'), pg_temp.until('mon 2:30', 'sara'),
        pg_temp.until('saved 9006', 'sara'), pg_temp.until('mon 2:30', 'mike')],
  array['01-06 22:15', '01-07 01:00', 'null', 'null', 'null'],
  'Given a free tech with a job at 5:15 PM that business day, then `freeUntil` is 5:15 PM in UTC; with the next one only the day after in the business''s time zone, or while busy, then it is null'
);
select is(
  (select string_agg(s.name || ' '
            || case when jsonb_typeof(a.answer) <> 'array' then a.answer::text else (
                 select string_agg((t ->> 'tech_id') || ' ' || (t ->> 'is_free') || ' '
                                     || coalesce((t ->> 'free_until')::timestamptz::text, 'null'), ', ' order by t ->> 'tech_id')
                   from jsonb_array_elements(a.answer) t) end, E'\n' order by s.name)
     from saved_answers s join answers a on a.name = s.name),
  (select string_agg(s.name || ' ' || (
            select string_agg((t ->> 'id') || ' ' || (t -> 'clashes' = '[]')::text || ' '
                                || case when t -> 'clashes' = '[]'
                                        then coalesce((t ->> 'free_until')::timestamptz::text, 'null') else 'null' end,
                              ', ' order by t ->> 'id')
              from jsonb_array_elements(s.answer -> 'techs') t
             where (t ->> 'id')::uuid <> pg_temp.who('olive')), E'\n' order by s.name)
     from saved_answers s),
  'Given a saved job at the same time and length, then each tech is free or busy as `getFreeTechs` says, with the same `freeUntil` for the free ones'
);
select is(
  pg_temp.said('mon 2:30', 'takes_offers'),
  'ann:true,dani:true,mike:true,sara:false',
  'Given a tech who turned offers off, then `takesOffers` is false; with no choice made, true'
);
-- Dex's answer has Olive, so it is the caller who is left out and not the owner.
select is(
  array[pg_temp.said('mon 2:30', 'is_free', array['olive']), pg_temp.said('mon 2:30', 'is_free', array['ann']),
        pg_temp.said('dex', 'is_free', array['olive'])],
  array[null, 'ann:true', 'olive:true'],
  'Given the caller can take jobs too, then they are not in the answer'
);
select is(
  (select case when jsonb_typeof(a.answer) <> 'array' then a.answer
               else (select jsonb_agg(t -> 'tech_id' order by o) from jsonb_array_elements(a.answer) with ordinality x(t, o)) end
     from answers a where a.name = 'mon 2:30'),
  jsonb_build_array(pg_temp.who('mike'), pg_temp.who('dani'), pg_temp.who('ann'), pg_temp.who('sara')),
  'Given a turned off member or one without `job.accept`, then they are not in the answer'
);

-- Permissions

-- The same call worked before the right went, so it is the right that is refused.
select is(
  (select jsonb_typeof(b.answer) || ' ' || (a.answer ->> 'error')
     from answers b, answers a where b.name = 'dex' and a.name = 'dex after'),
  'array 42501',
  'Given `job.assign` was taken away after the token was issued, then the database refuses'
);
select is(
  (select a.answer ->> 'error' from answers a where a.name = 'olive in b'),
  '42501',
  'Given an owner of business A, when they ask for business B, then the database refuses'
);
select is(
  pg_temp.said('dex', 'takes_offers'),
  'ann:null,dani:null,mike:null,olive:null,sara:null',
  'Given `job.assign` without `job.view_all`, then `takesOffers` is null for everyone'
);
select is(
  pg_temp.said('tue 2:00', 'is_free'),
  'ann:true,dani:false,mike:true,sara:true',
  'Given techs of business B with jobs at that time, when A asks, then none of them is in the answer'
);
select is(
  pg_temp.said('tue 2:00', 'is_free', array['mike']) || ' ' || (select answer ->> 'outcome' from assigned),
  'mike:true assigned',
  'Given a person in A and B with a job in B at that time, when A asks, then they are free in A, as `assignJob` in A says'
);
-- has_function_privilege raises on a missing function, so look the two up first.
select is(
  (select coalesce(string_agg(f.name || ' ' || coalesce((
            select string_agg(r, ',' order by r)
              from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
             where has_function_privilege(r, f.oid, 'EXECUTE')), 'no one'), '; ' order by f.name), 'missing')
     from (values ('dispatch.techs_free_at', to_regprocedure('dispatch.techs_free_at(uuid, timestamptz, integer)')),
                  ('jobs.tech_next_start', to_regprocedure('jobs.tech_next_start(uuid, uuid, timestamptz)'))) f (name, oid)
    where f.oid is not null),
  'dispatch.techs_free_at jovi_api; jobs.tech_next_start no one',
  'Given `jovi_api`, then it may run `dispatch.techs_free_at` and not `jobs.tech_next_start`; `anon` and `authenticated` may run neither'
);
select ok(
  (select p.prosecdef and p.provolatile = 's' from pg_proc p
    where p.oid = to_regprocedure('dispatch.techs_free_at(uuid, timestamptz, integer)')),
  'dispatch.techs_free_at is a read-only definer function'
);

select * from finish();
rollback;
