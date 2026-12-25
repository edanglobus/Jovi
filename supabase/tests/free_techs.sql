-- B145 acceptance: who is free for a job's time (the web assign drawer).
-- Spec: agent-os/specs/2026-12-15-0107-free-techs
-- B228 adds the answer's `job` (supabase/tests/free_techs_job.sql); the tech checks skip it.
-- The API calls jobs.free_techs(business, job) as the role jovi_api with the caller's claims.
-- Days are in January 2031 in New York (UTC-5, no clock needed). 17:00 NY = 22:00Z.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Olive owns Key Pro (New York) and does not take jobs. Mike, Ann, Dani, Sara and Ben are its
-- techs; Zed was a tech and is disabled; Dex dispatches and cannot take jobs. Bob owns Bob Locks
-- (Chicago), where Bo and Mike are techs.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000048a0', '+15550004810', now()),
  ('00000000-0000-0000-0000-0000000048a1', '+15550004811', now()),
  ('00000000-0000-0000-0000-0000000048a2', '+15550004812', now()),
  ('00000000-0000-0000-0000-0000000048a3', '+15550004813', now()),
  ('00000000-0000-0000-0000-0000000048a4', '+15550004814', now()),
  ('00000000-0000-0000-0000-0000000048a5', '+15550004815', now()),
  ('00000000-0000-0000-0000-0000000048a6', '+15550004816', now()),
  ('00000000-0000-0000-0000-0000000048a7', '+15550004817', now()),
  ('00000000-0000-0000-0000-0000000048b0', '+15550004820', now()),
  ('00000000-0000-0000-0000-0000000048b1', '+15550004821', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000048a0', '+15550004810', 'Olive'),
  ('00000000-0000-0000-0000-0000000048a1', '+15550004811', 'Mike'),
  ('00000000-0000-0000-0000-0000000048a2', '+15550004812', 'Ann'),
  ('00000000-0000-0000-0000-0000000048a3', '+15550004813', 'Dani'),
  ('00000000-0000-0000-0000-0000000048a4', '+15550004814', 'Sara'),
  ('00000000-0000-0000-0000-0000000048a5', '+15550004815', 'Ben'),
  ('00000000-0000-0000-0000-0000000048a6', '+15550004816', 'Zed'),
  ('00000000-0000-0000-0000-0000000048a7', '+15550004817', 'Dex'),
  ('00000000-0000-0000-0000-0000000048b0', '+15550004820', 'Bob'),
  ('00000000-0000-0000-0000-0000000048b1', '+15550004821', 'Bo');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000480a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000480b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000048ad', '00000000-0000-0000-0000-00000000480a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000048ae', '00000000-0000-0000-0000-00000000480a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000048af', '00000000-0000-0000-0000-00000000480a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000000048bd', '00000000-0000-0000-0000-00000000480b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000048be', '00000000-0000-0000-0000-00000000480b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000480a'::uuid, '00000000-0000-0000-0000-0000000048ad'::uuid, key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048af', k
    from unnest(array['job.view_all', 'job.assign']) k
  union all
  select '00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a0', '00000000-0000-0000-0000-0000000048ad', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a1', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a2', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a3', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a4', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a5', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a6', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a7', '00000000-0000-0000-0000-0000000048af', true),
  ('00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048b0', '00000000-0000-0000-0000-0000000048bd', true),
  ('00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048b1', '00000000-0000-0000-0000-0000000048be', true),
  ('00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048a1', '00000000-0000-0000-0000-0000000048be', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000048e1', '00000000-0000-0000-0000-00000000480a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000048e2', '00000000-0000-0000-0000-00000000480a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000048e3', '00000000-0000-0000-0000-00000000480a', 'lock_change', 'Lock change', 'lock', 40),
  ('00000000-0000-0000-0000-0000000048e4', '00000000-0000-0000-0000-00000000480b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000048f1', '00000000-0000-0000-0000-00000000480a', '+15551117777', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000048f3', '00000000-0000-0000-0000-00000000480b', '+15553337777', null, null, 1);

-- A Key Pro job: short id, status, tech, job type (e1 = 30 min, e2 = 60 min, e3 = 40 min), scheduled.
create function pg_temp.add_job(n text, status text, tech text, kind text, scheduled timestamptz)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id)
  values (('00000000-0000-0000-0000-0000000048' || n)::uuid, '00000000-0000-0000-0000-00000000480a',
          '00000000-0000-0000-0000-0000000048f1', ('00000000-0000-0000-0000-0000000048' || kind)::uuid,
          '1 Main St', '00000000-0000-0000-0000-0000000048a0', '2031-01-01 12:00Z', scheduled, status,
          case when tech is null then null else ('00000000-0000-0000-0000-0000000048' || tech)::uuid end)
$$;
-- Walks an accepted job to done, as the status trigger asks.
create function pg_temp.finish_job(n text) returns void language sql as $$
  update jobs.jobs set status = 'on_the_way' where id = ('00000000-0000-0000-0000-0000000048' || n)::uuid;
  update jobs.jobs set status = 'arrived' where id = ('00000000-0000-0000-0000-0000000048' || n)::uuid;
  update jobs.jobs set status = 'done', amount_cents = 18000, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = 7200, business_share_cents = 10800,
         closed_at = scheduled_at, closed_by = tech_id
   where id = ('00000000-0000-0000-0000-0000000048' || n)::uuid;
$$;

-- Friday 2031-01-03: c0 at 17:00 NY, nobody holds a job that day.
select pg_temp.add_job('c0', 'new', null, 'e2', '2031-01-03 22:00Z');
-- Monday 2031-01-06: c1 at 17:00 NY for 60 min, not taken.
-- Mike 01 16:30-17:30. Ben 11 17:00-17:40 and 12 17:20-18:20. Dani 21 12:00-13:00,
-- 22 14:40-15:10, 23 19:00 NY (00:00Z on the 7th). Sara 31 the day before at 17:00 NY.
-- c5 at 17:00 NY is deleted. Mike also holds d1 in Bob Locks at the same time.
select pg_temp.add_job('c1', 'new', null, 'e2', '2031-01-06 22:00Z');
select pg_temp.add_job('01', 'accepted', 'a1', 'e2', '2031-01-06 21:30Z');
select pg_temp.add_job('11', 'accepted', 'a5', 'e3', '2031-01-06 22:00Z');
select pg_temp.add_job('12', 'accepted', 'a5', 'e2', '2031-01-06 22:20Z');
select pg_temp.add_job('21', 'accepted', 'a3', 'e2', '2031-01-06 17:00Z');
select pg_temp.add_job('22', 'accepted', 'a3', 'e1', '2031-01-06 19:40Z');
select pg_temp.add_job('23', 'accepted', 'a3', 'e1', '2031-01-07 00:00Z');
select pg_temp.add_job('31', 'accepted', 'a4', 'e1', '2031-01-05 22:00Z');
select pg_temp.add_job('c5', 'new', null, 'e2', '2031-01-06 22:00Z');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000048c5';
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       scheduled_at, status, tech_id) values
  ('00000000-0000-0000-0000-0000000048d1', '00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048f3',
   '00000000-0000-0000-0000-0000000048e4', '9 Elm St', '00000000-0000-0000-0000-0000000048b0', '2031-01-01 12:00Z',
   '2031-01-06 21:30Z', 'accepted', '00000000-0000-0000-0000-0000000048a1');
-- Tuesday 2031-01-07: c2 at 17:00 NY held by Dani; Mike 05 16:00-17:00 (touching).
-- c3 at 10:00 NY held by Zed, who is disabled since.
select pg_temp.add_job('c2', 'accepted', 'a3', 'e2', '2031-01-07 22:00Z');
select pg_temp.add_job('05', 'accepted', 'a1', 'e2', '2031-01-07 21:00Z');
select pg_temp.add_job('c3', 'accepted', 'a6', 'e2', '2031-01-07 15:00Z');
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000480a' and user_id = '00000000-0000-0000-0000-0000000048a6';
-- Wednesday 2031-01-08: c4 at 17:00 NY; Ann's jobs at 16:30 NY are done (41), canceled (42),
-- deleted (43), new (44) and offered (45).
select pg_temp.add_job('c4', 'new', null, 'e2', '2031-01-08 22:00Z');
select pg_temp.add_job('41', 'accepted', 'a2', 'e2', '2031-01-08 21:30Z');
select pg_temp.finish_job('41');
select pg_temp.add_job('42', 'accepted', 'a2', 'e2', '2031-01-08 21:30Z');
update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000000048a0',
       cancel_reason = 'Customer called off'
 where id = '00000000-0000-0000-0000-000000004842';
select pg_temp.add_job('43', 'accepted', 'a2', 'e2', '2031-01-08 21:30Z');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-000000004843';
select pg_temp.add_job('44', 'new', 'a2', 'e2', '2031-01-08 21:30Z');
select pg_temp.add_job('45', 'offered', 'a2', 'e2', '2031-01-08 21:30Z');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;
-- Asks jobs.free_techs for a short job id. Until the function exists each test fails on its own
-- (a marker answer) instead of aborting the whole file.
create function pg_temp.ask(business uuid, n text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select jobs.free_techs($1, $2)' into answer
    using business, ('00000000-0000-0000-0000-0000000048' || n)::uuid;
  return answer;
exception when undefined_function then
  return '"jobs.free_techs is missing"'::jsonb;
end
$$;
-- One tech of an answer, by name.
create function pg_temp.tech(answer jsonb, who text) returns jsonb language sql as $$
  select t from jsonb_array_elements(answer->'techs') t where t->>'name' = who
$$;
-- Tech names of an answer, in the answer's order.
create function pg_temp.names(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(t->>'name', ',' order by o), '')
    from jsonb_array_elements(answer->'techs') with ordinality as x(t, o)
$$;
-- Short clash job ids of a tech, in the answer's order.
create function pg_temp.clash_ids(tech jsonb) returns text language sql as $$
  select coalesce(string_agg(right(c->>'job_id', 2), ',' order by o), '')
    from jsonb_array_elements(tech->'clashes') with ordinality as x(c, o)
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- Olive asks, through the granted door, one job per statement.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a0');
insert into answers values ('friday', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c0'));
insert into answers values ('monday', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c1'));
insert into answers values ('tuesday', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c2'));
insert into answers values ('zed', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c3'));
insert into answers values ('wednesday', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c4'));
insert into answers values ('deleted', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c5'));
insert into answers values ('missing', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'ff'));
insert into answers values ('other business', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'd1'));
reset role;

-- The list

select is(
  (select (answer->>'job_id') || ' ' || (answer->>'time_zone') || ' ' || (answer->>'start')::timestamptz::text
          || ' ' || (answer->>'minutes') || ' | '
          || (select string_agg(t->>'name' || ':' || (t->>'overlap_minutes') || ':' || (t->'clashes')::text, ','
                                order by t->>'name')
                from jsonb_array_elements(answer->'techs') t)
     from answers where name = 'friday'),
  '00000000-0000-0000-0000-0000000048c0 America/New_York ' || '2031-01-03 22:00Z'::timestamptz::text
    || ' 60 | Ann:0:[],Ben:0:[],Dani:0:[],Mike:0:[],Sara:0:[]',
  'Given a job today 17:00 for 60 min and five active techs with no other job, when the owner asks who is free, then each is listed with `overlapMinutes` 0, no clashes, and the job''s `start`, `minutes` and the business `timeZone` are in the answer'
);
select is(
  (select (t->>'overlap_minutes') || ' ' || jsonb_array_length(t->'clashes') || ' '
          || (t->'clashes'->0->>'job_id') || ' ' || (t->'clashes'->0->>'start')::timestamptz::text || ' '
          || (t->'clashes'->0->>'minutes')
     from answers, pg_temp.tech(answer, 'Mike') t where name = 'monday'),
  '30 1 00000000-0000-0000-0000-000000004801 ' || '2031-01-06 21:30Z'::timestamptz::text || ' 60',
  'Given Mike holds an accepted job 16:30 to 17:30, when the owner asks for a job 17:00 for 60 min, then Mike has `overlapMinutes` 30 and one clash with that job''s id, start and minutes'
);
select is(
  (select pg_temp.clash_ids(t) || ' ' || (t->>'overlap_minutes')
     from answers, pg_temp.tech(answer, 'Ben') t where name = 'monday'),
  '11,12 60',
  'Given Ben holds two accepted jobs 17:00 to 17:40 and 17:20 to 18:20, when the owner asks for a job 17:00 for 60 min, then both are clashes and `overlapMinutes` is 60, not 100'
);
select is(
  (select (t->>'overlap_minutes') || ' ' || (t->'clashes')::text || ' ' || (t->>'free_from')::timestamptz::text
     from answers, pg_temp.tech(answer, 'Mike') t where name = 'tuesday'),
  '0 [] ' || '2031-01-07 22:00Z'::timestamptz::text,
  'Given Mike''s other job ends 17:00, when the owner asks for a job starting 17:00, then Mike is free (touching is not overlap)'
);
select is(
  (select (t->>'overlap_minutes') || ' ' || (t->'clashes')::text
     from answers, pg_temp.tech(answer, 'Ann') t where name = 'wednesday'),
  '0 []',
  'Given Ann''s other job at that time is done, canceled, deleted, new or offered, when the owner asks, then Ann is free'
);
select is(
  (select string_agg(t->>'name' || ':' || pg_temp.clash_ids(t), ',' order by t->>'name')
     from answers, jsonb_array_elements(answer->'techs') t where name = 'monday'),
  (select string_agg(u.name || ':' || coalesce((select string_agg(right(b::text, 2), ',' order by o)
                                                  from unnest(jobs.tech_busy_job_ids(
                                                         '00000000-0000-0000-0000-00000000480a', u.id,
                                                         '00000000-0000-0000-0000-0000000048c1'))
                                                       with ordinality as x(b, o)), ''),
                     ',' order by u.name)
     from identity.users u
    where u.name in ('Ann', 'Ben', 'Dani', 'Mike', 'Sara') and u.id::text like '%48a_'),
  'Given a tech''s clashes, when the owner asks, then they are the ids jobs.tech_busy_job_ids gives for that tech and job'
);

-- Jobs that day (B376). Spec: agent-os/specs/2026-12-22-1805-open-offers

select is(
  (select string_agg(t->>'name' || ':' || (t->>'jobs_that_day'), ',' order by t->>'name')
     from answers, jsonb_array_elements(answer->'techs') t where name = 'monday'),
  'Ann:0,Ben:2,Dani:3,Mike:1,Sara:0',
  'Given the techs, then each has how many jobs they hold on the job''s day, in the business time zone'
);
select is(
  (select string_agg(a.name || ' ' || (pg_temp.tech(a.answer, 'Dani')->>'jobs_that_day'), ',' order by a.name)
     from answers a where a.name in ('monday', 'tuesday')),
  'monday 3,tuesday 1',
  'Given a job in the evening that is the next day in UTC, then it counts on the business''s day only'
);
select is(
  (select pg_temp.tech(answer, 'Ann')->>'jobs_that_day' from answers where name = 'wednesday'),
  '1',
  'Given done, canceled, deleted, new and offered jobs that day, then only the done one counts'
);
select is(
  (select pg_temp.tech(answer, 'Zed')->>'jobs_that_day' from answers where name = 'zed'),
  '1',
  'Given a tech who holds the asked job, then it counts'
);
select is(
  (select pg_temp.tech(answer, 'Mike')->>'jobs_that_day' from answers where name = 'monday'),
  '1',
  'Given a tech''s jobs in another business, then they do not count'
);

-- Assigns change c1, so they run after every read.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a0');
insert into answers values
  ('assign mike', dispatch.assign_job('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c1',
                                      '00000000-0000-0000-0000-0000000048a1', false));
insert into answers values
  ('assign ben', dispatch.assign_job('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c1',
                                     '00000000-0000-0000-0000-0000000048a5', false));
insert into answers values
  ('assign dani', dispatch.assign_job('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c1',
                                      '00000000-0000-0000-0000-0000000048a3', false));
reset role;
select is(
  (select (a.answer->>'outcome') || ' ' || (a.answer->'busy_job_ids')::text from answers a where a.name = 'assign mike')
    || ' / '
    || (select (a.answer->>'outcome') || ' ' || (a.answer->'busy_job_ids')::text from answers a where a.name = 'assign ben'),
  (select 'tech_busy ' || coalesce((select jsonb_agg(c->'job_id' order by o)
                                      from jsonb_array_elements(pg_temp.tech(answer, 'Mike')->'clashes')
                                           with ordinality as x(c, o)), 'null')::text
     from answers where name = 'monday')
    || ' / '
    || (select 'tech_busy ' || coalesce((select jsonb_agg(c->'job_id' order by o)
                                           from jsonb_array_elements(pg_temp.tech(answer, 'Ben')->'clashes')
                                                with ordinality as x(c, o)), 'null')::text
          from answers where name = 'monday'),
  'Given a tech''s clashes, when the owner assigns that tech without `allowOverlap`, then the 409 `tech_busy` `busyJobIds` are the same ids'
);
select is(
  (select (pg_temp.tech(m.answer, 'Dani')->>'overlap_minutes') || ' ' || (a.answer->>'outcome')
     from answers m, answers a where m.name = 'monday' and a.name = 'assign dani'),
  '0 assigned',
  'a tech listed free is assigned without 409'
);
select is(
  (select (t->>'free_from')::timestamptz::text || ' ' || (t->>'free_until')::timestamptz::text
     from answers, pg_temp.tech(answer, 'Dani') t where name = 'monday'),
  '2031-01-06 20:10Z'::timestamptz::text || ' ' || '2031-01-07 00:00Z'::timestamptz::text,
  'Given Dani''s jobs end 13:00 and 15:10 and start 19:00 that day, when the owner asks for a job 17:00 for 60 min, then Dani''s `freeFrom` is 15:10 and `freeUntil` is 19:00'
);
select is(
  (select (t ? 'free_from')::text || ' ' || coalesce(t->>'free_from', 'null') || ' ' || coalesce(t->>'free_until', 'null')
     from answers, pg_temp.tech(answer, 'Sara') t where name = 'monday'),
  'true null null',
  'Given Sara has no other job that business day, or only one the day before, when the owner asks, then her `freeFrom` and `freeUntil` are null'
);
select is(
  (select pg_temp.names(answer) from answers where name = 'monday'),
  'Ann,Dani,Sara,Mike,Ben',
  'Given free and overlapping techs, when the owner asks, then free techs come first, then fewer overlap minutes, then by name'
);
select is(
  (select (pg_temp.tech(answer, 'Dani')->>'current') || ' ' || (pg_temp.tech(answer, 'Dani')->'clashes')::text || ' '
          || (select string_agg(t->>'name' || ':' || (t->>'current'), ',' order by t->>'name')
                from jsonb_array_elements(answer->'techs') t where t->>'name' <> 'Dani')
     from answers where name = 'tuesday'),
  'true [] Ann:false,Ben:false,Mike:false,Sara:false',
  'Given a job held by Dani, when the owner asks, then Dani is listed with `current` true and her own job is not a clash; others have `current` false'
);
select is(
  (select pg_temp.names(answer) like '%Zed%' or pg_temp.names(answer) like '%Dex%'
          or pg_temp.names(answer) like '%Olive%'
     from answers where name = 'monday')::text
    || ' ' || (select pg_temp.tech(answer, 'Zed')->>'current' from answers where name = 'zed'),
  'false true',
  'Given a disabled tech, or a member who cannot take jobs, when the owner asks, then they are not listed (unless they hold this job)'
);
select is(
  (select string_agg(k, ',' order by k) from answers,
                jsonb_object_keys(case jsonb_typeof(answer) when 'object' then answer else '{}' end) k
          where name = 'monday')
    || ' | ' || (select string_agg(distinct k, ',' order by k)
                   from answers, jsonb_array_elements(answer->'techs') t, jsonb_object_keys(t) k where name = 'monday')
    || ' | ' || (select string_agg(distinct k, ',' order by k)
                   from answers, jsonb_array_elements(answer->'techs') t, jsonb_array_elements(t->'clashes') c,
                        jsonb_object_keys(c) k where name = 'monday')
    || ' | ' || (select ((answer - 'job')::text ~* 'carla|\+1555|main st|elm st|rekey|lock|amount|cents|phone|address|customer')::text
                   from answers where name = 'monday'),
  'job,job_id,minutes,start,techs,time_zone | clashes,current,free_from,free_until,id,jobs_that_day,name,off_until,overlap_minutes | job_id,minutes,start | false',
  'Given any tech in the answer, when it is read, then it has only id, name, current, overlap minutes, free times, days off, jobs that day and clash job ids and times: no customer, address, phone, money or job type'
);

-- Errors

select is(
  (select coalesce(answer::text, 'null') from answers where name = 'deleted')
    || ' ' || (select coalesce(answer::text, 'null') from answers where name = 'missing'),
  'null null',
  'Given no such job in the business, or a deleted one, when the owner asks, then the answer is null (404 `not_found`)'
);

-- Permissions

select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a1');
select ok(
  pg_temp.fails_with($$select jobs.free_techs('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c4')$$, '42501'),
  'Given a person without `job.assign` (a tech), when they ask, then the database refuses (42501)'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048b0');
select ok(
  pg_temp.fails_with($$select jobs.free_techs('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048c4')$$, '42501'),
  'Given someone not in the business, when they ask, then the database refuses'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a7');
insert into answers values ('dex', pg_temp.ask('00000000-0000-0000-0000-00000000480a', 'c4'));
reset role;
select is(
  (select pg_temp.names(answer) from answers where name = 'dex'),
  'Ann,Ben,Dani,Mike,Sara',
  'a member with `job.assign` who does not own the business asks too (the action is checked, not the role)'
);
select is(
  (select coalesce(answer::text, 'null') from answers where name = 'other business'),
  'null',
  'Given two businesses, when the owner of A asks about a job of B with A''s id, then the answer is null (404)'
);
select is(
  (select pg_temp.clash_ids(pg_temp.tech(answer, 'Mike')) || ' ' || (pg_temp.names(answer) like '%Bo,%' or pg_temp.names(answer) like '%Bo')::text
     from answers where name = 'monday'),
  '01 false',
  'and a tech''s jobs in B never count as clashes in A, and B''s techs are not listed'
);
select is(
  (select coalesce(string_agg(r, ',' order by r), '')
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('jobs.free_techs(uuid, uuid)') is not null
      and has_function_privilege(r, to_regprocedure('jobs.free_techs(uuid, uuid)'), 'EXECUTE')),
  'jovi_api',
  'Given a person other than jovi_api, when they call `jobs.free_techs` directly, then the database refuses'
);
select ok(
  (select p.prosecdef and p.provolatile in ('s', 'i')
     from pg_proc p where p.oid = to_regprocedure('jobs.free_techs(uuid, uuid)')),
  'jobs.free_techs is a read-only definer function'
);

select * from finish();
rollback;
