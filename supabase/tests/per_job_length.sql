-- B143 acceptance: a job keeps its own length (jobs.jobs.duration_minutes), copied from its job
-- type at create. Spec: agent-os/specs/2026-12-19-0530-per-job-length
-- jobs.create_job gains a last argument duration_minutes (null = the job type's length);
-- jobs.edit_job takes `duration_minutes` in changes; jobs.job_answer answers duration_minutes.
-- The calendar, My schedule, free techs and the overlap rule read the job's own length.
-- Lengths are read and set through dynamic SQL, so this file runs before the column exists.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

create function pg_temp.id(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000143' || n)::uuid
$$;
-- A clock time on a day three days ahead (Key Pro is on UTC).
create function pg_temp.at(clock text) returns timestamptz language sql stable as $$
  select date_trunc('day', now()) + interval '3 days' + clock::interval
$$;
create function pg_temp.day() returns date language sql stable as $$
  select (date_trunc('day', now()) + interval '3 days')::date
$$;
create function pg_temp.soon(minutes integer) returns timestamptz language sql stable as $$
  select now() + make_interval(mins => minutes)
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Mike, Ann, Tia, Ben, Sam and Dan
-- are its techs; Cal is a tech too (no job.create). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(n), '+1555143' || p, now()
    from (values ('a00', '0000'), ('a01', '0001'), ('a02', '0002'), ('a03', '0003'),
                 ('a04', '0004'), ('a05', '0005'), ('a06', '0006'), ('a07', '0007'),
                 ('a09', '0009')) u(n, p);
insert into identity.users (id, phone, name)
  select pg_temp.id(n), '+1555143' || p, name
    from (values ('a00', '0000', 'Olive'), ('a01', '0001', 'Mike'), ('a02', '0002', 'Ann'),
                 ('a03', '0003', 'Tia'), ('a04', '0004', 'Ben'), ('a05', '0005', 'Sam'),
                 ('a06', '0006', 'Cal'), ('a07', '0007', 'Dan'), ('a09', '0009', 'Bob')) u(n, p, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('b0a'), 'Key Pro', 'UTC', 40),
  (pg_temp.id('b0b'), 'Bob Locks', 'UTC', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('d0a'), pg_temp.id('b0a'), 'owner', 'Owner'),
  (pg_temp.id('d0e'), pg_temp.id('b0a'), 'technician', 'Technician'),
  (pg_temp.id('d0b'), pg_temp.id('b0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b0a'), pg_temp.id('d0a'), key from identity.permissions
  union all
  select pg_temp.id('b0b'), pg_temp.id('d0b'), key from identity.permissions
  union all
  select pg_temp.id('b0a'), pg_temp.id('d0e'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id('b0a'), pg_temp.id(n), pg_temp.id(case when n = 'a00' then 'd0a' else 'd0e' end), true
    from unnest(array['a00', 'a01', 'a02', 'a03', 'a04', 'a05', 'a06', 'a07']) n
  union all
  select pg_temp.id('b0b'), pg_temp.id('a09'), pg_temp.id('d0b'), true;
-- e45 is a 60-minute type only job c0f uses, so changing its length moves nothing else.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields) values
  (pg_temp.id('e30'), pg_temp.id('b0a'), 'car_lockout', 'Lockout', 'car', 30, '[]'),
  (pg_temp.id('e60'), pg_temp.id('b0a'), 'rekey', 'Rekey', 'key', 60, '[]'),
  (pg_temp.id('e45'), pg_temp.id('b0a'), 'deadbolt', 'Deadbolt', 'lock', 60, '[]'),
  (pg_temp.id('e9b'), pg_temp.id('b0b'), 'rekey', 'Rekey', 'key', 60, '[]');
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('b0a'), '+15551439999', 'Carla', '1 Main St', 1),
  (pg_temp.id('f9b'), pg_temp.id('b0b'), '+15551438888', 'Bea', '9 Elm St', 1);

-- Jobs made without a length, as before this change. Three days ahead unless said:
-- Mike: c01 X accepted 16:00 (Rekey, set to 90) | c02 Y new 17:00
-- Ann: c03 accepted 16:00 (Rekey, set to 30) | c04 new 16:30
-- Tia: c05 accepted 16:00 (Rekey) | c06 accepted 17:00
-- No tech: c07 new 16:00 | c08 offered 16:00 | c0b new | c0c new (set to 120) | c0d new (set to 120)
-- c0f new 10:00 (Deadbolt, set to 90) | c10 new, for Cal. Dan: c0e accepted 12:00.
-- Reminder jobs, Lockout, now + 20 minutes: Ben c09 | Sam c0a. Bob's job c9b.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address,
                       scheduled_at, created_by, updated_at)
  select pg_temp.id(j.n), pg_temp.id('b0a'), pg_temp.id('f01'), pg_temp.id(j.type), j.status,
         case when j.tech is not null then pg_temp.id(j.tech) end, '1 Main St', j.scheduled,
         pg_temp.id('a00'), '2026-01-01T00:00:00Z'
    from (values
      ('c01', 'e60', 'accepted', 'a01', pg_temp.at('16:00')),
      ('c02', 'e60', 'new', null, pg_temp.at('17:00')),
      ('c03', 'e60', 'accepted', 'a02', pg_temp.at('16:00')),
      ('c04', 'e60', 'new', null, pg_temp.at('16:30')),
      ('c05', 'e60', 'accepted', 'a03', pg_temp.at('16:00')),
      ('c06', 'e60', 'accepted', 'a03', pg_temp.at('17:00')),
      ('c07', 'e60', 'new', null, pg_temp.at('16:00')),
      ('c08', 'e60', 'offered', null, pg_temp.at('16:00')),
      ('c0b', 'e60', 'new', null, pg_temp.at('08:00')),
      ('c0c', 'e60', 'new', null, pg_temp.at('08:00')),
      ('c0d', 'e60', 'new', null, pg_temp.at('08:00')),
      ('c0e', 'e60', 'accepted', 'a07', pg_temp.at('12:00')),
      ('c0f', 'e45', 'new', null, pg_temp.at('10:00')),
      ('c10', 'e60', 'new', null, pg_temp.at('08:00')),
      ('c09', 'e30', 'accepted', 'a04', pg_temp.soon(20)),
      ('c0a', 'e30', 'accepted', 'a05', pg_temp.soon(20))
    ) as j (n, type, status, tech, scheduled);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c9b'), pg_temp.id('b0b'), pg_temp.id('f9b'), pg_temp.id('e9b'), '9 Elm St', pg_temp.id('a09'));
grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- The reminder sweep runs as the API timer, with no person.
create function pg_temp.as_system() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role jovi_api';
end
$$;

-- Job n's own length; null while the column is missing.
create function pg_temp.length_of(n text) returns integer language plpgsql security definer as $$
declare
  found integer;
begin
  execute 'select duration_minutes from jobs.jobs where id = $1' into found using pg_temp.id(n);
  return found;
exception when others then
  return null;
end
$$;
-- Sets job n's length as the database owner (fixtures); does nothing while the column is missing.
create function pg_temp.set_length(n text, minutes integer) returns void language plpgsql as $$
begin
  execute 'update jobs.jobs set duration_minutes = $1 where id = $2' using minutes, pg_temp.id(n);
exception when others then
  null;
end
$$;
-- Olive (or the caller set) creates a Key Pro job with id n at 09:00; length null = left out.
-- Answers {error: sqlstate} when the call fails.
create function pg_temp.create(n text, minutes integer) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  if minutes is null then
    execute 'select jobs.create_job($1, $2, $3, null, $4, $5, $6, false, null, null, null, $7, true)'
      into answer
      using pg_temp.id(n), pg_temp.id('b0a'), '+15551437777', '5 Pine St', pg_temp.id('e60'),
            pg_temp.at('09:00'), '{}'::jsonb;
  else
    execute 'select jobs.create_job($1, $2, $3, null, $4, $5, $6, false, null, null, null, $7, true, $8)'
      into answer
      using pg_temp.id(n), pg_temp.id('b0a'), '+15551437777', '5 Pine St', pg_temp.id('e60'),
            pg_temp.at('09:00'), '{}'::jsonb, minutes;
  end if;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
-- The caller edits job n of a business (allow_overlap as given). Answers {error: sqlstate} on failure.
create function pg_temp.edit_in(business text, n text, changes jsonb, allow boolean) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select jobs.edit_job($1, $2, $3, $4)' into answer
    using pg_temp.id(business), pg_temp.id(n), changes, allow;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.edit(n text, changes jsonb) returns jsonb language sql as $$
  select pg_temp.edit_in('b0a', n, changes, false)
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.row_of(n text) returns jobs.jobs language sql security definer as $$
  select * from jobs.jobs where id = pg_temp.id(n)
$$;
create function pg_temp.saved(n text) returns boolean language sql security definer as $$
  select exists (select 1 from jobs.jobs where id = pg_temp.id(n))
$$;
create function pg_temp.reminders(n text) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.id(n) and category = 'job_reminder'
$$;
create function pg_temp.changed_notes(n text) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.id(n) and category = 'job_changed'
$$;
create function pg_temp.updates_of(n text) returns integer language sql security definer as $$
  select count(*)::integer from audit.log
   where table_name = 'jobs.jobs' and row_id = pg_temp.id(n) and action = 'jobs.jobs.update'
$$;

create temp table answers (name text, answer jsonb);
grant all on answers to jovi_api;
-- The block or row for job n in a saved calendar, schedule or free techs answer.
create function pg_temp.item(name text, n text) returns jsonb language sql as $$
  select j from answers a, jsonb_array_elements(a.answer -> 'jobs') j
   where a.name = item.name and j ->> 'id' = pg_temp.id(n)::text
$$;

-- Lengths set on the fixtures, as the database owner.
select pg_temp.set_length('c01', 90);
select pg_temp.set_length('c03', 30);
select pg_temp.set_length('c0c', 120);
select pg_temp.set_length('c0d', 120);
select pg_temp.set_length('c0f', 90);

-- Length on the job (database and API)

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('made_plain', pg_temp.create('0d1', null));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'made_plain'),
           (select (answer -> 'job' ->> 'duration_minutes')::integer from answers where name = 'made_plain'),
           pg_temp.length_of('0d1')$$,
  $$values ('created', 60, 60)$$,
  'Given job type Rekey (60 min), when the owner creates a job without `durationMinutes`, then the job is saved and answered with `durationMinutes` 60'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('made_90', pg_temp.create('0d2', 90));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'made_90'),
           (select (answer -> 'job' ->> 'duration_minutes')::integer from answers where name = 'made_90'),
           pg_temp.length_of('0d2')$$,
  $$values ('created', 90, 90)$$,
  'Given job type Rekey (60 min), when the owner creates a job with `durationMinutes` 90, then the job is saved and answered with 90'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('made_4', pg_temp.create('0d3', 4)),
  ('made_1441', pg_temp.create('0d4', 1441)),
  ('edit_4', pg_temp.edit('c0b', '{"duration_minutes": 4}')),
  ('edit_1441', pg_temp.edit('c0b', '{"duration_minutes": 1441}')),
  ('edit_half', pg_temp.edit('c0b', '{"duration_minutes": 90.5}'));
reset role;
select results_eq(
  $$select (select answer ->> 'error' from answers where name = 'made_4'),
           (select answer ->> 'error' from answers where name = 'made_1441'),
           (select answer ->> 'error' from answers where name = 'edit_4'),
           (select answer ->> 'error' from answers where name = 'edit_1441'),
           (select answer ? 'error' from answers where name = 'edit_half'),
           pg_temp.saved('0d3') or pg_temp.saved('0d4'), pg_temp.length_of('c0b')$$,
  $$values ('23514', '23514', '23514', '23514', true, false, 60)$$,
  'Given `durationMinutes` 4, 1441 or 90.5, when createJob or editJob is called, then the database refuses it (check 5 to 1440 whole minutes) and nothing is saved'
);

select results_eq(
  $$select pg_temp.length_of('c02'), pg_temp.length_of('c09'), pg_temp.length_of('c9b'),
           (select attnotnull from pg_attribute
             where attrelid = 'jobs.jobs'::regclass and attname = 'duration_minutes' and not attisdropped),
           exists (select 1 from audit.columns
                    where table_name = 'jobs.jobs' and column_name = 'duration_minutes' and not personal)$$,
  $$values (60, 30, 60, true, true)$$,
  'Given jobs made before this change, when the migration runs, then each job''s length is its job type''s length (not null, and an `audit.columns` row)'
);

-- c0f is 90 minutes; its job type Deadbolt goes from 60 to 30, as editing a job type's length does.
update jobs.job_types set duration_minutes = 30 where id = pg_temp.id('e45');
select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('calendar_after_type', jobs.calendar(pg_temp.id('b0a'), pg_temp.day(), 1));
reset role;
select results_eq(
  $$select pg_temp.length_of('c0f'), (pg_temp.item('calendar_after_type', 'c0f') ->> 'minutes')::integer$$,
  $$values (90, 90)$$,
  'Given a job of 90 minutes, when the owner changes its job type''s length to 30 (editJobType), then the job keeps 90 and its calendar block stays 90 minutes'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('only_length', pg_temp.edit('c0b', '{"duration_minutes": 120}'));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'only_length'),
           (select (answer -> 'job' ->> 'duration_minutes')::integer from answers where name = 'only_length'),
           pg_temp.length_of('c0b')$$,
  $$values ('edited', 120, 120)$$,
  'Given a job of type Rekey (60 min), when the owner edits only its `durationMinutes` to 120, then the answer is `edited` with `durationMinutes` 120'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('new_type', pg_temp.edit('c0c', jsonb_build_object('job_type_id', pg_temp.id('e30'), 'custom_fields', '{}'::jsonb)));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'new_type'),
           (select (answer -> 'job' ->> 'duration_minutes')::integer from answers where name = 'new_type'),
           pg_temp.length_of('c0c')$$,
  $$values ('edited', 30, 30)$$,
  'Given a job of 120 minutes, when the owner changes its job type to Lockout (30 min) without `durationMinutes`, then the job''s length becomes 30'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('new_type_45', pg_temp.edit('c0d', jsonb_build_object('job_type_id', pg_temp.id('e30'), 'custom_fields', '{}'::jsonb,
                                                          'duration_minutes', 45)));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'new_type_45'), pg_temp.length_of('c0d')$$,
  $$values ('edited', 45)$$,
  'Given the same job type change with `durationMinutes` 45, when it runs, then the length is 45'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('same_length', pg_temp.edit('c0e', '{"duration_minutes": 60}'));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'same_length'),
           (select (answer -> 'job' ->> 'duration_minutes')::integer from answers where name = 'same_length'),
           (select answer -> 'tech_notified' from answers where name = 'same_length'),
           (pg_temp.row_of('c0e')).updated_at = '2026-01-01T00:00:00Z', pg_temp.updates_of('c0e'),
           pg_temp.changed_notes('c0e')$$,
  $$values ('edited', 60, 'false'::jsonb, true, 0, 0)$$,
  'Given a job of 60 minutes, when the owner edits `durationMinutes` to 60, then nothing changes and no notification is written'
);

-- Calendar, My schedule, free techs (before any assign below changes Mike's day)

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('calendar', jobs.calendar(pg_temp.id('b0a'), pg_temp.day(), 1));
reset role;
select is(
  (pg_temp.item('calendar', 'c01') ->> 'minutes')::integer, 90,
  'Given Mike''s accepted job at 16:00 with length 90 on a 60-minute job type, when the owner reads the calendar, then its block has `minutes` 90'
);

select pg_temp.as_caller(pg_temp.id('a01'));
insert into answers values ('mike_schedule', jobs.my_schedule(pg_temp.day(), 1));
reset role;
select is(
  (pg_temp.item('mike_schedule', 'c01') ->> 'minutes')::integer, 90,
  'Given that job, when Mike reads My schedule, then it has `minutes` 90'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('free', jobs.free_techs(pg_temp.id('b0a'), pg_temp.id('c02')));
reset role;
select results_eq(
  $$select t -> 'clashes'
      from answers a, jsonb_array_elements(a.answer -> 'techs') t
     where a.name = 'free' and t ->> 'id' = pg_temp.id('a01')::text$$,
  $$values (jsonb_build_array(jsonb_build_object('job_id', pg_temp.id('c01'), 'start', pg_temp.at('16:00'),
                                                 'minutes', 90)))$$,
  'Given that job, when the owner reads free techs for another job at 17:00 (60 min), then Mike is listed as busy with that job (16:00 to 17:30)'
);

select results_eq(
  $$select array(select j ->> 'id' from answers a, jsonb_array_elements(a.answer -> 'jobs') j
                  where a.name = 'mike_schedule' order by j ->> 'id')$$,
  $$values (array[pg_temp.id('c01')::text])$$,
  'Given a tech of business A, when they read My schedule, then lengths of other techs'' jobs are never shown (only their own jobs, as today)'
);

-- Overlap

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('assign_y', dispatch.assign_job(pg_temp.id('b0a'), pg_temp.id('c02'), pg_temp.id('a01')));
reset role;
select results_eq(
  $$select (select answer from answers where name = 'assign_y'), (pg_temp.row_of('c02')).tech_id$$,
  $$values (jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', jsonb_build_array(pg_temp.id('c01'))),
            null::uuid)$$,
  'Given Mike holds accepted job X at 16:00 with length 90 (job type 60), when the owner assigns him job Y at 17:00, then the answer is `tech_busy` with X in `busyJobIds`'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('assign_touch', dispatch.assign_job(pg_temp.id('b0a'), pg_temp.id('c04'), pg_temp.id('a02')));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'assign_touch'), (pg_temp.row_of('c04')).tech_id$$,
  $$values ('assigned', pg_temp.id('a02'))$$,
  'Given the same X with length 30, when the owner assigns Y at 16:30, then it is not an overlap (ends touch)'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('longer_busy', pg_temp.edit('c05', '{"duration_minutes": 90}'));
reset role;
select results_eq(
  $$select (select answer from answers where name = 'longer_busy'), pg_temp.length_of('c05'),
           pg_temp.changed_notes('c05')$$,
  $$values (jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', jsonb_build_array(pg_temp.id('c06'))),
            60, 0)$$,
  'Given Mike holds accepted jobs X at 16:00 (60 min) and Y at 17:00, when the owner edits X''s `durationMinutes` to 90 without `allowOverlap`, then the answer is 409 `tech_busy` with Y in `busyJobIds` and X keeps 60'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('longer_anyway', pg_temp.edit_in('b0a', 'c05', '{"duration_minutes": 90}', true));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'longer_anyway'), pg_temp.length_of('c05'),
           pg_temp.changed_notes('c05')$$,
  $$values ('edited', 90, 1)$$,
  'Given the same edit with `allowOverlap` true, when it runs, then X is 90 minutes, the answer is `edited`, and Mike gets one `job_changed` notification'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('untaken_new', pg_temp.edit('c07', '{"duration_minutes": 240}')),
  ('untaken_offered', pg_temp.edit('c08', '{"duration_minutes": 240}'));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'untaken_new'),
           (select answer ->> 'outcome' from answers where name = 'untaken_offered'),
           pg_temp.length_of('c07'), pg_temp.length_of('c08')$$,
  $$values ('edited', 'edited', 240, 240)$$,
  'Given a job not taken yet (new or offered), when the owner changes its length, then no overlap check runs and the edit saves'
);

-- Reminder: Sam's c0a changes length before the first sweep; Ben's c09 after it.

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('sam_length', pg_temp.edit('c0a', '{"duration_minutes": 45}'));
select pg_temp.as_system();
insert into answers values ('sweep1', messaging.remind_scheduled_jobs(30, 100));
select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('ben_length', pg_temp.edit('c09', '{"duration_minutes": 45}'));
select pg_temp.as_system();
insert into answers values ('sweep2', messaging.remind_scheduled_jobs(30, 100));
reset role;

select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'ben_length'), pg_temp.length_of('c09'),
           pg_temp.reminders('c09')$$,
  $$values ('edited', 45, 1)$$,
  'Given Mike''s accepted job at 16:00 was already reminded, when the owner changes only its length, then the sweep makes no second reminder'
);
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'sam_length'), pg_temp.length_of('c0a'),
           pg_temp.reminders('c0a'),
           (select remind_for = (pg_temp.row_of('c0a')).scheduled_at from messaging.notifications
             where job_id = pg_temp.id('c0a') and category = 'job_reminder')$$,
  $$values ('edited', 45, 1, true)$$,
  'Given Mike''s accepted job at 16:00 not reminded yet, when the owner changes its length, then the sweep reminds 30 minutes before 16:00, once'
);

-- Permissions

select pg_temp.as_caller(pg_temp.id('a06'));
insert into answers values
  ('cal_create', pg_temp.create('0d5', 90)),
  ('cal_edit', pg_temp.edit('c10', '{"duration_minutes": 120}'));
reset role;
select results_eq(
  $$select (select answer ->> 'error' from answers where name = 'cal_create'),
           (select answer ->> 'error' from answers where name = 'cal_edit'),
           pg_temp.saved('0d5'), pg_temp.length_of('c10')$$,
  $$values ('42501', '42501', false, 60)$$,
  'Given a caller without `job.create`, when they send createJob or editJob with `durationMinutes`, then they get 403 and nothing is saved'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('other_business', pg_temp.edit('c9b', '{"duration_minutes": 120}'));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'other_business'), pg_temp.length_of('c9b')$$,
  $$values ('not_found', 60)$$,
  'Given an owner of business A, when they edit the length of a job of business B, then they get 404 and the job keeps its length'
);

select pg_temp.as_caller(pg_temp.id('a09'));
insert into answers values ('bob_into_a', pg_temp.edit_in('b0a', 'c0b', '{"duration_minutes": 200}', false));
reset role;
select results_eq(
  $$select (select answer ->> 'error' from answers where name = 'bob_into_a'), pg_temp.length_of('c0b')$$,
  $$values ('42501', 120)$$,
  'Given the owner of business B, when they call edit_job for business A with a length, then the database refuses and the job keeps its length (derived)'
);

select ok(
  to_regprocedure('jobs.create_job(uuid,uuid,text,text,text,uuid,timestamptz,boolean,integer,text,text,jsonb,boolean)') is null
    and to_regprocedure('jobs.create_job(uuid,uuid,text,text,text,uuid,timestamptz,boolean,integer,text,text,jsonb,boolean,integer,integer)') is not null,
  'Given the new length argument, when the migration runs, then jobs.create_job is dropped and made again with `duration_minutes` last (one signature, derived)'
);

select ok(
  case when to_regprocedure('jobs.create_job(uuid,uuid,text,text,text,uuid,timestamptz,boolean,integer,text,text,jsonb,boolean,integer,integer)') is null then false
       else has_function_privilege('jovi_api', 'jobs.create_job(uuid,uuid,text,text,text,uuid,timestamptz,boolean,integer,text,text,jsonb,boolean,integer,integer)', 'execute')
            and not exists (select 1 from unnest(array['authenticated', 'anon', 'service_role']) r
                             where has_function_privilege(r, 'jobs.create_job(uuid,uuid,text,text,text,uuid,timestamptz,boolean,integer,text,text,jsonb,boolean,integer,integer)', 'execute')) end,
  'Given the new jobs.create_job, when anyone but `jovi_api` calls it, then the database refuses (granted to `jovi_api` only, derived)'
);

select * from finish();
rollback;
