-- B138 acceptance: a tech's own taken jobs across their businesses (jobs.my_schedule).
-- Spec: agent-os/specs/2026-12-15-0025-my-schedule
-- The API calls jobs.my_schedule as the role jovi_api with the caller's claims. Fixed days are in
-- January 2031 (no clock needed); the "no from" test sits around now().
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Key Pro (New York): Olive owns it; Mike, Ann and Zed are techs, Zed disabled later.
-- Bob Locks (Chicago): Bob owns it; Mike and Bo are techs. Empty Co (Chicago): Mike is a tech, no jobs.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000048a0', '+15550004810', now()),
  ('00000000-0000-0000-0000-0000000048a1', '+15550004811', now()),
  ('00000000-0000-0000-0000-0000000048a2', '+15550004812', now()),
  ('00000000-0000-0000-0000-0000000048a4', '+15550004814', now()),
  ('00000000-0000-0000-0000-0000000048b0', '+15550004820', now()),
  ('00000000-0000-0000-0000-0000000048b1', '+15550004821', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000048a0', '+15550004810', 'Olive'),
  ('00000000-0000-0000-0000-0000000048a1', '+15550004811', 'Mike'),
  ('00000000-0000-0000-0000-0000000048a2', '+15550004812', 'Ann'),
  ('00000000-0000-0000-0000-0000000048a4', '+15550004814', 'Zed'),
  ('00000000-0000-0000-0000-0000000048b0', '+15550004820', 'Bob'),
  ('00000000-0000-0000-0000-0000000048b1', '+15550004821', 'Bo');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000480a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000480b', 'Bob Locks', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000000480c', 'Empty Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000048ad', '00000000-0000-0000-0000-00000000480a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000048ae', '00000000-0000-0000-0000-00000000480a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000048bd', '00000000-0000-0000-0000-00000000480b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000048be', '00000000-0000-0000-0000-00000000480b', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000048cd', '00000000-0000-0000-0000-00000000480c', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000048ce', '00000000-0000-0000-0000-00000000480c', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000480a'::uuid, '00000000-0000-0000-0000-0000000048ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000480c', '00000000-0000-0000-0000-0000000048ce', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a0', '00000000-0000-0000-0000-0000000048ad', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a1', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a2', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480a', '00000000-0000-0000-0000-0000000048a4', '00000000-0000-0000-0000-0000000048ae', true),
  ('00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048b0', '00000000-0000-0000-0000-0000000048bd', true),
  ('00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048a1', '00000000-0000-0000-0000-0000000048be', true),
  ('00000000-0000-0000-0000-00000000480b', '00000000-0000-0000-0000-0000000048b1', '00000000-0000-0000-0000-0000000048be', true),
  ('00000000-0000-0000-0000-00000000480c', '00000000-0000-0000-0000-0000000048a1', '00000000-0000-0000-0000-0000000048ce', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000048e1', '00000000-0000-0000-0000-00000000480a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000048e3', '00000000-0000-0000-0000-00000000480b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000048f1', '00000000-0000-0000-0000-00000000480a', '+15551117777', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000048f3', '00000000-0000-0000-0000-00000000480b', '+15553337777', null, null, 1);

-- A job: short id, business (a or b), status, tech, scheduled, made.
create function pg_temp.add_job(n text, biz text, status text, tech text, scheduled timestamptz,
                                made timestamptz default '2031-01-06 12:00Z')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id)
  values (('00000000-0000-0000-0000-0000000048' || n)::uuid,
          ('00000000-0000-0000-0000-00000000480' || biz)::uuid,
          ('00000000-0000-0000-0000-0000000048f' || case biz when 'a' then '1' else '3' end)::uuid,
          ('00000000-0000-0000-0000-0000000048e' || case biz when 'a' then '1' else '3' end)::uuid,
          case biz when 'a' then '1 Main St' else '9 Elm St' end,
          ('00000000-0000-0000-0000-0000000048' || case biz when 'a' then 'a0' else 'b0' end)::uuid,
          made, scheduled, status,
          case when tech is null then null else ('00000000-0000-0000-0000-0000000048' || tech)::uuid end)
$$;

-- Monday 2031-01-06: New York 05:00Z to 05:00Z next day; Chicago 06:00Z to 06:00Z next day.
-- 01 Mike accepted 10:00 NY; 02 Mike on the way 11:00 NY; 03 Mike arrived 12:00 NY;
-- 04 Mike done; 05 Mike canceled; 06 Mike deleted; 07 Ann accepted; 08 offered, not taken;
-- 09 Mike "now" job made 11:30 NY; 0a Mike 23:30 NY (Tuesday 04:30Z); 0b Mike 00:30 NY Tuesday;
-- 0c Mike Monday a week later; d1 Mike 10:00 Chicago; d2 Mike 08:00 Chicago; d3 Bo (Chicago);
-- d4 Mike 23:30 Chicago Monday (Tuesday in New York and UTC; same instant as 0b, so after it by id).
select pg_temp.add_job('01', 'a', 'accepted', 'a1', '2031-01-06 15:00Z');
select pg_temp.add_job('02', 'a', 'on_the_way', 'a1', '2031-01-06 16:00Z');
select pg_temp.add_job('03', 'a', 'arrived', 'a1', '2031-01-06 17:00Z');
select pg_temp.add_job('04', 'a', 'done', 'a1', '2031-01-06 13:00Z');
select pg_temp.add_job('05', 'a', 'canceled', 'a1', '2031-01-06 14:00Z');
select pg_temp.add_job('06', 'a', 'accepted', 'a1', '2031-01-06 20:00Z');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-000000004806';
select pg_temp.add_job('07', 'a', 'accepted', 'a2', '2031-01-06 18:00Z');
select pg_temp.add_job('08', 'a', 'offered', null, '2031-01-06 19:00Z');
select pg_temp.add_job('09', 'a', 'accepted', 'a1', null, '2031-01-06 16:30Z');
select pg_temp.add_job('0a', 'a', 'accepted', 'a1', '2031-01-07 04:30Z');
select pg_temp.add_job('0b', 'a', 'accepted', 'a1', '2031-01-07 05:30Z');
select pg_temp.add_job('0c', 'a', 'accepted', 'a1', '2031-01-13 15:00Z');
select pg_temp.add_job('d1', 'b', 'accepted', 'a1', '2031-01-06 16:00Z');
select pg_temp.add_job('d2', 'b', 'accepted', 'a1', '2031-01-06 14:00Z');
select pg_temp.add_job('d3', 'b', 'accepted', 'b1', '2031-01-06 15:00Z');
select pg_temp.add_job('d4', 'b', 'accepted', 'a1', '2031-01-07 05:30Z');
-- Zed holds a job, then is disabled.
select pg_temp.add_job('0d', 'a', 'accepted', 'a4', '2031-01-06 21:00Z');
-- Around now(): noon New York a week out (day 7) and a day after that (day 8).
select pg_temp.add_job('10', 'a', 'accepted', 'a1',
  (((now() at time zone 'America/New_York')::date + 6) + time '12:00') at time zone 'America/New_York');
select pg_temp.add_job('11', 'a', 'accepted', 'a1',
  (((now() at time zone 'America/New_York')::date + 7) + time '12:00') at time zone 'America/New_York');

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
-- Job ids of a schedule answer, short, in the answer's order.
create function pg_temp.ids(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(right(r->>'id', 2), ',' order by o), '')
    from jsonb_array_elements(answer->'jobs') with ordinality as j(r, o)
$$;
create function pg_temp.row_of(answer jsonb, n text) returns jsonb language sql as $$
  select r from jsonb_array_elements(answer->'jobs') r where right(r->>'id', 2) = n
$$;
-- Business names of a schedule answer, in the answer's order.
create function pg_temp.names(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(b->>'name', ',' order by o), '')
    from jsonb_array_elements(answer->'businesses') with ordinality as x(b, o)
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a1');
insert into answers values
  ('monday', jobs.my_schedule('2031-01-06', 1)),
  ('tuesday', jobs.my_schedule('2031-01-07', 1)),
  ('week', jobs.my_schedule('2031-01-06', 7)),
  ('default', jobs.my_schedule(null, 7));
reset role;

select is(
  (select (r->>'business_id') || ' ' || (r->>'status') || ' ' || (r->>'start')::timestamptz::text || ' '
          || (r->>'minutes') || ' ' || (r->>'day') || ' ' || (r->>'address') || ' ' || (r->>'job_type')
     from answers, pg_temp.row_of(answer, '01') r where name = 'monday'),
  '00000000-0000-0000-0000-00000000480a accepted ' || '2031-01-06 15:00Z'::timestamptz::text
    || ' 30 2031-01-06 1 Main St {"icon": "car", "name": "Car lockout"}',
  'Given a job I took scheduled today at 14:00 business time, when I ask my schedule, then it shows with start, its job type, address, length, business id and day'
);
select is(
  (select (pg_temp.row_of(answer, '01')->>'scheduled_at')::timestamptz from answers where name = 'monday'),
  '2031-01-06 15:00Z'::timestamptz,
  'a scheduled job carries scheduled_at'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'monday'), 'd2,01,02,d1,09,03,0a,d4',
  'Given my jobs accepted, on the way and arrived in the day asked, when I ask my schedule, then all show, ordered by start then id; done, canceled and deleted jobs do not'
);
select is(
  (select (r->>'start')::timestamptz::text || ' ' || coalesce(r->>'scheduled_at', 'null')
     from answers, pg_temp.row_of(answer, '09') r where name = 'monday'),
  '2031-01-06 16:30Z'::timestamptz::text || ' null',
  'Given a "now" job I took, when I ask my schedule for the day it was made, then it starts when it was made and scheduled_at is null'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'default'), '10',
  'Given no from, when I ask my schedule, then it starts at each business''s today and runs 7 days; a job on day 8 does not show'
);
select is(
  (select (r->>'start')::timestamptz > now() from answers, pg_temp.row_of(answer, '10') r where name = 'default')::text
    || '/' || (select string_agg(b->>'today', ',' order by b->>'name') from answers, jsonb_array_elements(answer->'businesses') b where name = 'default'),
  'true/' || (now() at time zone 'America/Chicago')::date::text || ',' || (now() at time zone 'America/Chicago')::date::text
    || ',' || (now() at time zone 'America/New_York')::date::text,
  'with no from, each business answers its own today'
);
select is(
  (select (pg_temp.ids(answer) like '%0a%')::text from answers where name = 'monday')
    || '/' || (select (pg_temp.ids(answer) like '%0a%')::text from answers where name = 'tuesday'),
  'true/false',
  'Given a job at 23:30 business time, when I ask for that day, then it is on that day, not the next, even when the server''s day differs'
);
select is(
  (select (pg_temp.row_of(answer, 'd4')->>'day') from answers where name = 'monday')
    || '/' || (select pg_temp.ids(answer) from answers where name = 'tuesday'),
  '2031-01-06/0b',
  'a job at 23:30 Chicago is Monday there although it is Tuesday in New York and UTC'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'week'), 'd2,01,02,d1,09,03,0a,0b,d4',
  'Given days 7 from a Monday, when I ask my schedule, then jobs of that Monday to Sunday show and none of the next Monday'
);
select is(
  (select pg_temp.names(answer) from answers where name = 'monday'), 'Bob Locks,Empty Co,Key Pro',
  'Given I work jobs in three businesses, when I ask my schedule, then all are listed sorted by name, even one with no jobs'
);
select is(
  (select (b->>'id') || ' ' || (b->>'time_zone') || ' ' || (b->>'today')
     from answers, jsonb_array_elements(answer->'businesses') b where name = 'monday' and b->>'name' = 'Key Pro'),
  '00000000-0000-0000-0000-00000000480a America/New_York ' || (now() at time zone 'America/New_York')::date::text,
  'a business carries id, time zone and its today'
);
select ok(
  (select not (pg_temp.row_of(answer, '01') ?| array['customer_id', 'customer_name', 'phone', 'amount_cents'])
     from answers where name = 'monday'),
  'a job carries no customer, phone or money'
);

-- Permissions.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a2');
insert into answers values ('ann', jobs.my_schedule('2031-01-06', 7));
reset role;
select is(
  (select pg_temp.ids(answer) || '/' || pg_temp.names(answer) from answers where name = 'ann'), '07/Key Pro',
  'Given another tech''s job in my business, or a job offered to me that I have not taken, when I ask my schedule, then it does not show'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a0');
insert into answers values ('olive', jobs.my_schedule('2031-01-06', 7));
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048b0');
insert into answers values ('bob', jobs.my_schedule('2031-01-06', 7));
reset role;
select is(
  (select pg_temp.names(answer) || '|' || pg_temp.ids(answer) from answers where name = 'olive')
    || '/' || (select pg_temp.names(answer) || '|' || pg_temp.ids(answer) from answers where name = 'bob'),
  'Key Pro|/Bob Locks|',
  'Given a business I am not in, when I ask my schedule, then neither it nor its jobs show (an owner holds no jobs here)'
);

-- Mike leaves Bob Locks; Zed is disabled.
update identity.memberships set active = false
 where user_id = '00000000-0000-0000-0000-0000000048a1' and business_id = '00000000-0000-0000-0000-00000000480b';
update identity.memberships set active = false
 where user_id = '00000000-0000-0000-0000-0000000048a4';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a1');
insert into answers values ('mike_left', jobs.my_schedule('2031-01-06', 7));
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a4');
insert into answers values ('zed', jobs.my_schedule('2031-01-06', 7));
reset role;
select is(
  (select pg_temp.names(answer) || '|' || pg_temp.ids(answer) from answers where name = 'mike_left'),
  'Empty Co,Key Pro|01,02,09,03,0a,0b',
  'Given I was disabled in a business, when I ask my schedule, then that business and its jobs are gone at once'
);
select is(
  (select pg_temp.names(answer) || '|' || pg_temp.ids(answer) from answers where name = 'zed'), '|',
  'a disabled tech has no business and no job'
);

-- The technician role of Key Pro loses job.update_status.
delete from identity.role_permissions
 where role_id = '00000000-0000-0000-0000-0000000048ae' and permission_key = 'job.update_status';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a1');
insert into answers values ('mike_role', jobs.my_schedule('2031-01-06', 7));
reset role;
select is(
  (select pg_temp.names(answer) || '|' || pg_temp.ids(answer) from answers where name = 'mike_role'),
  'Empty Co|',
  'Given my role lost job.update_status in a business, when I ask my schedule, then that business and its jobs are gone at once'
);

-- Who may call the function.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000048a1');
select ok(
  not pg_temp.fails_with($$select jobs.my_schedule('2031-01-06', 1)$$, '42501'),
  'jovi_api may call jobs.my_schedule'
);
reset role;
set local role authenticated;
select ok(
  pg_temp.fails_with($$select jobs.my_schedule('2031-01-06', 1)$$, '42501'),
  'Given a person other than jovi_api (authenticated), when they call jobs.my_schedule directly, then the database refuses'
);
reset role;
set local role anon;
select ok(
  pg_temp.fails_with($$select jobs.my_schedule('2031-01-06', 1)$$, '42501'),
  'Given an anonymous caller, when they call jobs.my_schedule directly, then the database refuses'
);
reset role;
select ok(
  not has_function_privilege('public', 'jobs.my_schedule(date, integer)', 'execute'),
  'the function is not granted to public'
);

select * from finish();
rollback;
