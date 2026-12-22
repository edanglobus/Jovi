-- B155 acceptance: job number per business. Spec: agent-os/specs/2026-12-15-0552-job-number
-- Names the builder must match: column jobs.jobs.number; unique index jobs_business_number
-- (business_id, number); before-insert trigger numbers when number is null; an update trigger
-- refuses a changed number; jobs.job_answer / jobs.board_row / jobs.search_jobs items carry
-- `number`; jobs.backfill_job_numbers() numbers rows whose number is null per business by
-- (created_at, id) from 1001 and is what the migration calls (the test runs it on its own).
begin;
set local check_function_bodies = off;
create extension if not exists pgtap with schema extensions;
select plan(21);
-- Signals run at commit (B420); a table with waiting ones can't be altered or truncated below.
set constraints all immediate;

create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-000' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- Lou (1) owns N1, N2 and S. Bea (2) owns B. Mike (10) is a tech in S; Sam (11) too.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), now() from unnest(array['1','2','10','11']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), nm
    from unnest(array['1','2','10','11'], array['Lou','Bea','Mike','Sam']) as t(n, nm);
create function pg_temp.biz(n text, nm text) returns void language plpgsql as $$
begin
  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (pg_temp.u('b', n), nm, 'America/Chicago', 40);
  insert into identity.roles (id, business_id, key, name) values
    (pg_temp.u('f', n || '1'), pg_temp.u('b', n), 'owner', 'Owner'),
    (pg_temp.u('f', n || '2'), pg_temp.u('b', n), 'technician', 'Technician');
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select pg_temp.u('b', n), pg_temp.u('f', n || '1'), key from identity.permissions
    union all
    select pg_temp.u('b', n), pg_temp.u('f', n || '2'), k
      from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
  insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
    (pg_temp.u('d', n), pg_temp.u('b', n), 'car_lockout', 'Car lockout', 'car', 30);
  insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (pg_temp.u('c', n), pg_temp.u('b', n), '+15557770' || lpad(n, 3, '0'), 'Cus ' || n, 'Old', 1);
end $$;
select pg_temp.biz(n, 'Biz ' || n) from unnest(array['1','2','3','4','5']) n;  -- N1 N2 S B Z
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.u('b', '1'), pg_temp.u('a', '1'), pg_temp.u('f', '11')),
  (pg_temp.u('b', '2'), pg_temp.u('a', '1'), pg_temp.u('f', '21')),
  (pg_temp.u('b', '3'), pg_temp.u('a', '1'), pg_temp.u('f', '31')),
  (pg_temp.u('b', '4'), pg_temp.u('a', '2'), pg_temp.u('f', '41')),
  (pg_temp.u('b', '3'), pg_temp.u('a', '10'), pg_temp.u('f', '32')),
  (pg_temp.u('b', '3'), pg_temp.u('a', '11'), pg_temp.u('f', '32'));

-- A job in business n (code is the last digits of its id); number null lets the database number it.
create function pg_temp.job(code text, n text, num integer default null, st text default 'new',
    tech text default null, addr text default '1 Main St', cust text default null,
    made timestamptz default '2031-01-01 00:00Z') returns void language plpgsql as $$
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id, number, duration_minutes)
  values (pg_temp.u('e', code), pg_temp.u('b', n), pg_temp.u('c', coalesce(cust, n)), pg_temp.u('d', n),
          addr, pg_temp.u('a', '1'), made, made, st,
          case when tech is null then null else pg_temp.u('a', tech) end, num, 30);
exception when undefined_column then
  -- Before the migration: save the job without a number so the asserts fail, not the file.
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id)
  values (pg_temp.u('e', code), pg_temp.u('b', n), pg_temp.u('c', coalesce(cust, n)), pg_temp.u('d', n),
          addr, pg_temp.u('a', '1'), made, made, st,
          case when tech is null then null else pg_temp.u('a', tech) end);
end $$;
-- Runs a statement and keeps going when it fails.
create function pg_temp.try(statement text) returns void language plpgsql as $$
begin execute statement; exception when others then null; end $$;
create function pg_temp.num(code text) returns integer language sql as $$
  select (to_jsonb(j) ->> 'number')::integer from jobs.jobs j where id = pg_temp.u('e', code)
$$;
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- Numbering.
select pg_temp.job('101', '1'), pg_temp.job('102', '1'), pg_temp.job('201', '2');
select is(
  array[pg_temp.num('101'), pg_temp.num('102')], array[1001, 1002],
  'Given a business with no jobs, when the first job is created, then its number is 1001, and the next one is 1002'
);
select is(
  array[pg_temp.num('101'), pg_temp.num('201')], array[1001, 1001],
  'Given two businesses, when each creates its first job, then both jobs are number 1001 (unique per business, not global)'
);
select pg_temp.job('103', '1'), pg_temp.job('104', '1');
select is(
  array[pg_temp.num('103'), pg_temp.num('104')], array[1003, 1004],
  'Given two jobs created in one business at the same moment, when both are saved, then they get two different numbers in a row'
);
select ok(
  (select i.indisunique and pg_get_indexdef(i.indexrelid) like '%(business_id, number)%'
     from pg_index i where i.indexrelid = to_regclass('jobs.jobs_business_number')),
  'Given the migration, when it ran, then jobs_business_number is a unique index on (business_id, number)'
);
select ok(
  pg_temp.fails_with($$select pg_temp.job('199', '1', 1001)$$, '23505'),
  'Given a job inserted twice with the same number in one business, when the second is saved, then the database refuses it (unique per business)'
);
select pg_temp.job('105', '1');
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '105');
select pg_temp.job('106', '1');
select is(
  array[pg_temp.num('105'), pg_temp.num('106')], array[1005, 1006],
  'Given job 1005 is deleted, when the next job is created, then it is number 1006 (a number is never used again)'
);
-- A number never changes after the job is saved.
select pg_temp.try('update jobs.jobs set number = 1099 where id = ''' || pg_temp.u('e', '101') || '''');
select is(
  pg_temp.num('101'), 1001,
  'Given a saved job, when anyone tries to change its number, then it stays the same'
);

grant usage on schema extensions to jovi_api;
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- A create sent twice with the same id (business N2 has job 1001 already).
select pg_temp.as_caller(pg_temp.u('a', '1'));
create temp table sent as select
  jobs.create_job(pg_temp.u('e', '202'), pg_temp.u('b', '2'), '+15550009001', 'Carla', '1 Main St',
                  pg_temp.u('d', '2'), null, false, null, null, null, '{}', false) as first,
  null::jsonb as again;
update sent set again = jobs.create_job(pg_temp.u('e', '202'), pg_temp.u('b', '2'), '+15550009001',
  'Carla', '1 Main St', pg_temp.u('d', '2'), null, false, null, null, null, '{}', false);
reset role;
select is(
  (select array[first #>> '{job,number}', again ->> 'outcome', again #>> '{job,number}'] from sent),
  array['1002', 'existing', '1002'],
  'Given a create sent twice with the same id, when the second answers `existing`, then it answers the same number'
);
select pg_temp.job('203', '2');
select is(
  pg_temp.num('203'), 1003,
  'Given a replayed create, when the next new job is saved, then it takes the following number'
);
select is(
  (select (first #>> '{job,number}')::integer from sent), 1002,
  'Given an owner, when they create a job, then the answer''s job carries its number'
);

-- Board rows. The jobs above are scheduled in 2031, so one more is made now to be on the board.
select pg_temp.job('107', '1', made => now());
select pg_temp.as_caller(pg_temp.u('a', '1'));
create temp table board as select jobs.board(pg_temp.u('b', '1')) as answer;
reset role;
select ok(
  (select count(*) > 0 and bool_and(r ? 'number')
     from board, jsonb_array_elements(coalesce(answer -> 'open_now', '[]') || coalesce(answer -> 'today', '[]')
                                      || coalesce(answer -> 'closed', '[]')) r),
  'Given an owner, when they read the board, then every job row carries its number'
);

-- Search. S (business 3): 1042 and 10420, and the customer whose phone holds 1042 with job 1500.
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  values (pg_temp.u('c', '6'), pg_temp.u('b', '3'), '+15551042999', 'Phone Pat', 'Elm Rd', 1);
select pg_temp.job('301', '3', 1042, addr => '5 Oak St'),
       pg_temp.job('302', '3', 10420, addr => '7 Pine Rd'),
       pg_temp.job('303', '3', 1500, 'offered', addr => '9 Elm Ct', cust => '6'),
       pg_temp.job('308', '3', 2001, 'accepted', '11', '11 Fir Way'),
       pg_temp.job('309', '3', 2002, 'accepted', '10', '12 Fir Way');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '309');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', '309');
update jobs.jobs set status = 'done', amount_cents = 6000, payment_method = 'cash', paid_to = 'tech',
       tech_percent = 40, tech_share_cents = 2400, business_share_cents = 3600,
       closed_at = now() - interval '25 hours', closed_by = tech_id
 where id = pg_temp.u('e', '309');
-- B has a 1042 of its own.
select pg_temp.job('401', '4', 1042, addr => 'B Street');

-- Numbers of the items the search answers, in number order.
create function pg_temp.s(term text, statuses text[] default null, biz text default '3') returns text
language plpgsql as $$
declare answer jsonb;
begin
  answer := jobs.search_jobs(case when biz is null then null else pg_temp.u('b', biz) end, term,
    statuses, null, null, null, null, null, null, null, null, null, null, 50);
  return coalesce((select string_agg(i ->> 'number', ',' order by (i ->> 'id')) from
    jsonb_array_elements(answer -> 'items') i), '');
end $$;

select pg_temp.as_caller(pg_temp.u('a', '1'));
select is(
  (select string_agg(i ->> 'number', ',' order by (i ->> 'number')::integer) from jsonb_array_elements(
     jobs.search_jobs(pg_temp.u('b', '3'), null, null, null, null, null, null, null, null,
       null, null, null, null, 50) -> 'items') i),
  '1042,1500,2001,2002,10420',
  'Given an owner, when they search the job list, then every item carries its number'
);
select is(pg_temp.s('1042', array['new']), '1042',
  'Given job 1042 in the business, when the owner searches "1042", then job 1042 is found');
select is(pg_temp.s('#1042', array['new']), '1042',
  'Given job 1042 in the business, when the owner searches "#1042", then job 1042 is found');
select is(pg_temp.s('#1042'), '1042,1500',
  'Given jobs 1042 and 10420, when the owner searches "#1042", then only job 1042 is found by number (exact, not "contains")');
select is(pg_temp.s('1042', array['offered']), '1500',
  'Given a customer whose phone holds "1042", when the owner searches "1042", then that customer''s jobs are found too (B24 matches still apply)');
select is(pg_temp.s('#1042', array['new']) || '|' || pg_temp.s('#1042', array['done']), '1042|',
  'Given job number search and a status filter, when they run together, then only jobs matching both come back');
select is(
  (select string_agg(i ->> 'business_id', ',') from jsonb_array_elements(
     jobs.search_jobs(null, '#1042', array['new'], null, null, null, null, null, null, null, null,
                      null, null, 50) -> 'items') i),
  pg_temp.u('b', '3')::text,
  'Given business A''s job 1042 and business B''s job 1042, when a user of A searches "#1042", then they get only A''s job'
);
reset role;

select pg_temp.as_caller(pg_temp.u('a', '11'));
create temp table sams as select pg_temp.s('2001') as found;
select pg_temp.as_caller(pg_temp.u('a', '10'));
select is((select found from sams) || '|' || pg_temp.s('2001'), '2001|',
  'Given a tech, when they search the number of another tech''s job, then it is not found');
select is(
  (select array[i ->> 'number', coalesce(i ->> 'customer_name', 'null'), coalesce(i ->> 'address', 'null')]
     from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), '2002', null, null, null, null,
       null, null, null, null, null, null, null, 50) -> 'items') i),
  array['2002', 'null', 'null'],
  'Given a tech''s own job closed 24 hours ago or more, when they search its number, then it is found with customer name and address null (the number is not personal data)'
);
reset role;

-- Backfill: old jobs have no number yet. Business Z, made out of order.
select pg_temp.try('alter table jobs.jobs alter column number drop not null');
alter table jobs.jobs disable trigger user;
select pg_temp.job('501', '5', made => '2031-01-03 00:00Z'), pg_temp.job('502', '5', made => '2031-01-01 00:00Z'),
       pg_temp.job('503', '5', made => '2031-01-02 00:00Z');
alter table jobs.jobs enable trigger user;
select pg_temp.try('select jobs.backfill_job_numbers()');
select is(
  array[pg_temp.num('502'), pg_temp.num('503'), pg_temp.num('501')], array[1001, 1002, 1003],
  'Given jobs saved before this change, when the migration runs, then each business''s jobs are numbered from 1001 by when they were made'
);

select * from finish();
rollback;
