-- B627 acceptance in the database: a job done before its planned day stands on the day it was closed,
-- in the lists, the calendar, Today's totals and the customer's last job.
-- Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000627' || tag)::uuid
$$;
-- Chicago time, December 2026.
create function pg_temp.dec(day integer, hour integer) returns timestamptz language sql immutable as $$
  select make_timestamp(2026, 12, day, hour, 0, 0) at time zone 'America/Chicago'
$$;

insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('a00'), '+15550062700', now());
insert into identity.users (id, phone, name) values (pg_temp.id('a00'), '+15550062700', 'Ann');
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('00a'), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551627001', 'Grace', '7 Cedar Ct', 5);

-- Written as they stand, triggers and keys off.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       scheduled_at, status, status_changed_at, closed_at, amount_cents, cancel_reason,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents,
                       number, duration_minutes)
  select pg_temp.id(tag), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e00'), '7 Cedar Ct',
         pg_temp.id('a00'), pg_temp.dec(20, 9), planned, status, closed, closed,
         case status when 'done' then 9500 end, case status when 'canceled' then 'Changed mind' end,
         case status when 'done' then 'cash' end, case status when 'done' then 'business' end,
         case status when 'done' then 0 end, case status when 'done' then 0 end,
         case status when 'done' then 9500 end, number, 60
    from (values
      ('c01', 1001, 'done', pg_temp.dec(27, 10), pg_temp.dec(24, 16)),     -- early
      ('c02', 1002, 'done', pg_temp.dec(24, 18), pg_temp.dec(24, 9)),      -- earlier the same day
      ('c03', 1003, 'done', pg_temp.dec(23, 10), pg_temp.dec(24, 11)),     -- a day late
      ('c04', 1004, 'canceled', pg_temp.dec(27, 12), pg_temp.dec(24, 12)),
      ('c05', 1005, 'done', null, pg_temp.dec(24, 12))                     -- a job for now
    ) v(tag, number, status, planned, closed);
set local session_replication_role = origin;

select is(
  (select string_agg(number::text || ' ' || to_char(jobs.shown_start(status, scheduled_at, created_at,
            closed_at, 'America/Chicago') at time zone 'America/Chicago', 'DD HH24'), ', ' order by number)
     from jobs.jobs where business_id = pg_temp.id('00a')),
  '1001 24 16, 1002 24 18, 1003 23 10, 1004 27 12, 1005 20 09',
  'Only a job done on an earlier day than planned stands at its close'
);
select is(
  jobs.shown_start('done', '2026-12-25 04:00+00', now(), '2026-12-25 07:00+00', 'America/Chicago'),
  '2026-12-25 04:00+00'::timestamptz,
  'Days are the business''s own, not UTC: closed after the plan is never early'
);

create function pg_temp.as_owner() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true)
$$;
select pg_temp.as_owner();

create function pg_temp.numbers(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(i ->> 'number', ',' order by i ->> 'number'), '')
    from jsonb_array_elements(answer -> 'items') i
$$;
create function pg_temp.found_on(day integer) returns text language sql as $$
  select pg_temp.numbers(jobs.search_jobs(pg_temp.id('00a'), null, null, null, null, null, null, null, null,
    pg_temp.dec(day, 0), pg_temp.dec(day + 1, 0), null, null, 50))
$$;
select is(pg_temp.found_on(24), '1001,1002', 'The list of Dec 24 has the job that was closed that day');
select is(pg_temp.found_on(27), '1004', 'The list of its planned day does not');
select is(
  (select i ->> 'planned_start' is not null and (i ->> 'planned_start')::timestamptz = pg_temp.dec(27, 10)
     from jsonb_array_elements(jobs.search_jobs(pg_temp.id('00a'), '1001', null, null, null, null, null,
       null, null, null, null, null, null, 50) -> 'items') i),
  true, 'Its row says when it was planned'
);
select is(
  (select count(i ->> 'planned_start')::integer
     from jsonb_array_elements(jobs.search_jobs(pg_temp.id('00a'), null, null, null, null, null, null,
       null, null, null, null, null, null, 50) -> 'items') i),
  1, 'No other row does'
);
select is(
  (select string_agg(i ->> 'number', ',' order by i ->> 'number')
     from jsonb_array_elements(jobs.jobs_table(pg_temp.id('00a'), null, null, null, null, null, null, null,
       null, null, null, null, null, null, null, null, false, pg_temp.dec(24, 20), null, null, null, null,
       50) -> 'items') i
    where i ->> 'day' = '2026-12-24'),
  '1001,1002', 'The Jobs table groups it under the day it was closed'
);

create function pg_temp.on_calendar(day integer) returns text language sql as $$
  select coalesce(string_agg(j ->> 'id', ',' order by j ->> 'start'), '')
    from jsonb_array_elements(jobs.calendar(pg_temp.id('00a'), make_date(2026, 12, day), 1) -> 'jobs') j
$$;
select is(pg_temp.on_calendar(24), pg_temp.id('c01') || ',' || pg_temp.id('c02'),
          'The calendar draws it on the day it was closed');
select is(pg_temp.on_calendar(27), '', 'And not on its planned day');

select is(
  (jobs.today_at(pg_temp.id('00a'), pg_temp.dec(24, 20)) -> 'totals' ->> 'jobs')::integer, 2,
  'Today counts the jobs its schedule lists'
);
select is(
  (select start from jobs.customer_last_job(pg_temp.id('00a'), array[pg_temp.id('d01')])),
  pg_temp.dec(27, 12), 'The last job of the customer goes by the same day'
);
select * from finish();
rollback;
