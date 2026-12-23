-- B502 acceptance: calendar jobs carry the customer's name, since when they are late and the tech's
-- phone, by the board's rules, and canceled jobs only when asked for.
-- Spec: agent-os/specs/2026-12-23-0651-calendar-customers
-- Names the builder must match: jobs.calendar(business, from_day, days, include_canceled default
-- false) answers, per job, the new keys customer_name, late_since and tech_phone. One function, so
-- the API version still running finds it with three arguments. now() stands still in this
-- transaction, so the board and the calendar are read at the same moment.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000502' || lpad(short, 3, '0'))::uuid $$;

-- Seed without triggers: a job on the way for an hour can't be walked there.
set local session_replication_role = replica;

-- Key Pro (0a): Olive owns it, Ann, Ben and Cal (no phone) are techs. Hal sees every job but no
-- customer and no team, and takes jobs too. Vic sees jobs and customers, not the team.
-- Bob Locks (0b): Bob owns it, Bea is its tech. Hal is an owner there: his rights in Bob Locks must
-- not open anything in Key Pro.
insert into identity.users (id, phone, name)
  select pg_temp.u(v.id), v.phone, v.name
    from (values ('0a0', '+15555020010', 'Olive'), ('0a1', '+15555020011', 'Ann'),
                 ('0a2', '+15555020012', 'Ben'), ('0a3', null, 'Cal'),
                 ('0a8', '+15555020018', 'Hal'), ('0a9', '+15555020019', 'Vic'),
                 ('0b0', '+15555020020', 'Bob'), ('0b1', '+15555020021', 'Bea')) v(id, phone, name);
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.u('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1a8'), pg_temp.u('00a'), 'helper', 'Helper'),
  (pg_temp.u('1a9'), pg_temp.u('00a'), 'office', 'Office'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner'),
  (pg_temp.u('1b1'), pg_temp.u('00b'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p
   where r.id in (pg_temp.u('1a0'), pg_temp.u('1b0')) and p.key <> 'job.accept'
  union all
  select r.business_id, r.id, k from identity.roles r, unnest(array['job.accept', 'job.update_status']) k
   where r.id in (pg_temp.u('1a1'), pg_temp.u('1b1'))
  union all
  select pg_temp.u('00a'), pg_temp.u('1a8'), k
    from unnest(array['job.view_all', 'job.accept', 'job.update_status']) k
  union all
  select pg_temp.u('00a'), pg_temp.u('1a9'), k from unnest(array['job.view_all', 'customer.view']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u(v.b), pg_temp.u(v.p), pg_temp.u(v.r)
    from (values ('00a', '0a0', '1a0'), ('00a', '0a1', '1a1'), ('00a', '0a2', '1a1'),
                 ('00a', '0a3', '1a1'), ('00a', '0a8', '1a8'), ('00a', '0a9', '1a9'),
                 ('00b', '0b0', '1b0'), ('00b', '0b1', '1b1'), ('00b', '0a8', '1b0')) v(b, p, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.u('2b0'), pg_temp.u('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110502', 'Kevin Brooks', 1),
  (pg_temp.u('3a1'), pg_temp.u('00a'), '+15551120502', null, 1),
  (pg_temp.u('3b0'), pg_temp.u('00b'), '+15551110502', 'Other Kevin', 1);

-- Minutes from now to the start, and since the status changed.
-- c1 accepted 14 minutes past its start, c2 15 minutes (Ann). c3 Ben on the way for 59 minutes, c4
-- for 60 with a start still to come. c5 Cal, 41 minutes late. c6 no tech, no customer name. c7 Ann
-- arrived. c8 Ann done. c9 Ann, canceled 20 minutes past its start. d0 deleted. d1 Hal's own, on
-- the way for two hours.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       number, duration_minutes, scheduled_at, status, status_changed_at, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, deleted_at)
  select pg_temp.u(v.id), pg_temp.u(v.b), pg_temp.u(v.customer), pg_temp.u(v.type), '1 Main St',
         pg_temp.u('0a0'), now() - interval '2 days', v.n, 60, now() + make_interval(mins => v.start),
         v.status, now() - make_interval(mins => v.changed), pg_temp.u(v.tech),
         case v.status when 'done' then 15000 end, case v.status when 'done' then 'cash' end,
         case v.status when 'done' then 'business' end, case v.status when 'done' then 0 end,
         case v.status when 'done' then 0 end, case v.status when 'done' then 15000 end,
         case when v.status in ('done', 'canceled') then now() - make_interval(mins => v.changed) end,
         case when v.id = '0d0' then now() end
    from (values
      ('0c1', '00a', '3a0', '2a0', 1001, -14, 'accepted', 200, '0a1'),
      ('0c2', '00a', '3a0', '2a0', 1002, -15, 'accepted', 200, '0a1'),
      ('0c3', '00a', '3a0', '2a0', 1003, -20, 'on_the_way', 59, '0a2'),
      ('0c4', '00a', '3a0', '2a0', 1004, 30, 'on_the_way', 60, '0a2'),
      ('0c5', '00a', '3a0', '2a0', 1005, -41, 'accepted', 200, '0a3'),
      ('0c6', '00a', '3a1', '2a0', 1006, -120, 'new', 200, null),
      ('0c7', '00a', '3a0', '2a0', 1007, -25, 'arrived', 5, '0a1'),
      ('0c8', '00a', '3a0', '2a0', 1008, -180, 'done', 1, '0a1'),
      ('0c9', '00a', '3a0', '2a0', 1009, -20, 'canceled', 1, '0a1'),
      ('0d0', '00a', '3a0', '2a0', 1010, -20, 'canceled', 1, '0a1'),
      ('0d1', '00a', '3a0', '2a0', 1011, -90, 'on_the_way', 120, '0a8'),
      ('0e1', '00b', '3b0', '2b0', 1001, -50, 'accepted', 200, '0b1')
    ) v(id, b, customer, type, n, start, status, changed, tech);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.sign_in(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- Yesterday to tomorrow, so every job is in it at any hour. Until the function exists each test
-- fails on its own, not the whole file.
create function pg_temp.calendar(person text, business text, canceled boolean default false)
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.sign_in(person);
  begin
    execute 'select jobs.calendar($1, $2, 3, $3)' into answer
      using pg_temp.u(business), (now() at time zone 'America/New_York')::date - 1, canceled;
  exception
    when undefined_function then answer := '{"error": "missing", "jobs": []}';
    when insufficient_privilege then answer := '{"error": "refused", "jobs": []}';
  end;
  reset role;
  return answer;
end
$$;
create function pg_temp.board(person text, business text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.sign_in(person);
  answer := jobs.board(pg_temp.u(business));
  reset role;
  return answer;
end
$$;
-- "c2 value" per job, in id order; "missing" when the job has no such key, "null" when null.
create function pg_temp.values_of(answer jsonb, key text) returns text language sql as $$
  select coalesce(string_agg(right(j ->> 'id', 2) || ' '
           || case when j ? key then coalesce(j ->> key, 'null') else 'missing' end,
           ', ' order by j ->> 'id'), answer ->> 'error')
    from jsonb_array_elements(answer -> 'jobs') j
$$;
-- The late jobs as "c2 since phone name", from the calendar and from Needs you on the board.
create function pg_temp.late_in_calendar(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', right(j ->> 'id', 2), (j ->> 'late_since')::timestamptz,
           coalesce(j ->> 'tech_phone', 'null'), coalesce(j ->> 'customer_name', 'null')),
           ', ' order by j ->> 'id'), 'none')
    from jsonb_array_elements(answer -> 'jobs') j where j ->> 'late_since' is not null
$$;
create function pg_temp.late_on_board(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', right(n #>> '{job,id}', 2),
           (n ->> 'late_since')::timestamptz, coalesce(n ->> 'tech_phone', 'null'),
           coalesce(n #>> '{job,customer_name}', 'null')), ', ' order by n #>> '{job,id}'), 'none')
    from jsonb_array_elements(answer -> 'needs_you') n where n ->> 'reason' = 'late'
$$;

create temp table answers as
  select v.name, pg_temp.calendar(v.person, '00a', v.canceled) as calendar,
         pg_temp.board(v.person, '00a') as board
    from (values ('olive', '0a0', false), ('olive canceled', '0a0', true), ('hal', '0a8', false),
                 ('hal canceled', '0a8', true), ('vic', '0a9', false)) v(name, person, canceled);
create function pg_temp.cal(name text) returns jsonb language sql as
  $$ select a.calendar from answers a where a.name = cal.name $$;
create function pg_temp.brd(name text) returns jsonb language sql as
  $$ select a.board from answers a where a.name = brd.name $$;

-- Customer name
select is(
  pg_temp.values_of(pg_temp.cal('olive'), 'customer_name'),
  'c1 Kevin Brooks, c2 Kevin Brooks, c3 Kevin Brooks, c4 Kevin Brooks, c5 Kevin Brooks, c6 null, '
    || 'c7 Kevin Brooks, c8 Kevin Brooks, d1 Kevin Brooks',
  'Given a caller with customer.view, when they read the calendar, then each job has the customer''s name (null when none is saved)'
);
select is(
  pg_temp.values_of(pg_temp.cal('hal'), 'customer_name'),
  'c1 null, c2 null, c3 null, c4 null, c5 null, c6 null, c7 null, c8 null, d1 null',
  'Given a caller without customer.view in this business, though they have it in another and hold a job here, when they read the calendar, then every name is null'
);
select is(
  (select count(*)::text from jsonb_array_elements(pg_temp.cal('hal canceled') -> 'jobs') j
    where j ->> 'customer_name' is not null or j::text ~ 'Kevin')
    || ' of ' || jsonb_array_length(pg_temp.cal('hal canceled') -> 'jobs'),
  '0 of 10',
  'Given a caller without customer.view, when they ask with include_canceled, then no name comes with the canceled job either'
);

-- Late
select is(
  pg_temp.late_in_calendar(pg_temp.cal('olive')),
  format('c2 %s +15555020011 Kevin Brooks, c4 %s +15555020012 Kevin Brooks, c5 %s null Kevin Brooks, d1 %s +15555020018 Kevin Brooks',
         now() - interval '15 minutes', now() - interval '60 minutes', now() - interval '41 minutes',
         now() - interval '90 minutes'),
  'Given jobs at 14 and 15 minutes past their start, and on the way for 59 and 60 minutes, when the calendar is read, then only those at 15 and 60 are late, since the board''s moment'
);
select is(
  pg_temp.late_in_calendar(pg_temp.cal('olive')), pg_temp.late_on_board(pg_temp.brd('olive')),
  'Given late jobs, when the owner reads both, then lateSince, techPhone and the name match the board'
);
select is(
  pg_temp.late_in_calendar(pg_temp.cal('hal')), pg_temp.late_on_board(pg_temp.brd('hal')),
  'and they match for a caller without customer.view and team.manage'
);
select is(
  pg_temp.late_in_calendar(pg_temp.cal('vic')), pg_temp.late_on_board(pg_temp.brd('vic')),
  'and they match for a caller with customer.view and no team.manage'
);
select is(
  pg_temp.values_of(pg_temp.cal('olive'), 'tech_phone'),
  'c1 +15555020011, c2 +15555020011, c3 +15555020012, c4 +15555020012, c5 null, c6 null, '
    || 'c7 +15555020011, c8 null, d1 +15555020018',
  'Given the owner, when the calendar is read, then techPhone is there while a tech holds the open job, and null with no tech, no saved phone or a closed job (the Jobs table rule)'
);
select is(
  pg_temp.values_of(pg_temp.cal('vic'), 'tech_phone') || ' / ' || pg_temp.values_of(pg_temp.cal('hal'), 'tech_phone'),
  'c1 null, c2 null, c3 null, c4 null, c5 null, c6 null, c7 null, c8 null, d1 null / '
    || 'c1 null, c2 null, c3 null, c4 null, c5 null, c6 null, c7 null, c8 null, d1 null',
  'Given a caller without team.manage in this business, even with it in another, when the calendar is read, then techPhone is null'
);

-- Canceled
select is(
  pg_temp.values_of(pg_temp.cal('olive'), 'status'),
  'c1 accepted, c2 accepted, c3 on_the_way, c4 on_the_way, c5 accepted, c6 new, c7 arrived, c8 done, d1 on_the_way',
  'Given a canceled job, when the calendar is read without includeCanceled, then it is left out'
);
select is(
  pg_temp.values_of(pg_temp.cal('olive canceled'), 'status'),
  'c1 accepted, c2 accepted, c3 on_the_way, c4 on_the_way, c5 accepted, c6 new, c7 arrived, c8 done, c9 canceled, d1 on_the_way',
  'and with it, it is there; a deleted one never is'
);
select is(
  (select concat_ws(' ', coalesce(j ->> 'late_since', 'null'), coalesce(j ->> 'tech_phone', 'null'),
                    j ->> 'customer_name')
     from jsonb_array_elements(pg_temp.cal('olive canceled') -> 'jobs') j where right(j ->> 'id', 2) = 'c9'),
  'null null Kevin Brooks',
  'Given a canceled job past its start, when it shows, then it is not late, has no phone to call and keeps the customer''s name'
);

-- Another business
select is(
  pg_temp.calendar('0b0', '00a', true) ->> 'error', 'refused',
  'Given the owner of another business, when they read this calendar, then the database refuses'
);
select is(
  pg_temp.calendar('0b1', '00a', true) ->> 'error', 'refused',
  'Given a tech of another business, when they read this calendar, then the database refuses'
);
select is(
  pg_temp.values_of(pg_temp.calendar('0a8', '00b', true), 'customer_name') || ' '
    || pg_temp.values_of(pg_temp.calendar('0a8', '00b', true), 'tech_phone'),
  'e1 Other Kevin e1 +15555020021',
  'Given a person who owns one business and helps in another, when they read their own, then only its job, name and phone show'
);

-- Address (B531): "" unless the caller sees the job's customer, as in the Jobs table.
-- Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
select is(
  pg_temp.values_of(pg_temp.cal('vic'), 'address'),
  'c1 1 Main St, c2 1 Main St, c3 1 Main St, c4 1 Main St, c5 1 Main St, c6 1 Main St, '
    || 'c7 1 Main St, c8 1 Main St, d1 1 Main St',
  'Given a caller with customer.view, when they read the calendar, then each job has its address'
);
select is(
  pg_temp.values_of(pg_temp.cal('hal canceled'), 'address'),
  'c1 , c2 , c3 , c4 , c5 , c6 , c7 , c8 , c9 , d1 1 Main St',
  'Given a caller without customer.view here, though they have it in another business, when they read the calendar, then address is "" on every job but their own open one, the canceled ones too'
);
set local session_replication_role = replica;
update jobs.jobs set status = 'done', closed_at = now(), amount_cents = 15000, payment_method = 'cash',
                     paid_to = 'business', tech_percent = 0, tech_share_cents = 0,
                     business_share_cents = 15000
 where id = pg_temp.u('0d1');
set local session_replication_role = origin;
select is(
  pg_temp.values_of(pg_temp.calendar('0a8', '00a'), 'address'),
  'c1 , c2 , c3 , c4 , c5 , c6 , c7 , c8 , d1 ',
  'and once their own job is done, its address is "" too'
);

-- The function
select is(
  (select array_agg(p.oid::regprocedure::text order by 1) from pg_proc p
    where p.pronamespace = 'jobs'::regnamespace and p.proname = 'calendar'),
  array['jobs.calendar(uuid,date,integer,boolean)'],
  'Given the migration, when it ran, then only one jobs.calendar exists, with the choice of canceled jobs last'
);
select is(
  (select string_agg(r, ',' order by r)
     from pg_proc p, unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where p.pronamespace = 'jobs'::regnamespace and p.proname = 'calendar' and p.pronargs = 4
      and has_function_privilege(r, p.oid, 'EXECUTE')),
  'jovi_api',
  'and only jovi_api may call it'
);

select * from finish();
rollback;
