-- B204 acceptance: editing a taken job's time moves its reminder and checks overlap.
-- Spec: agent-os/specs/2026-12-19-0245-edit-time-reminder
-- jobs.edit_job(business, job, changes, allow_overlap default false) answers tech_busy
-- {busy_job_ids} for a taken job whose time window changes over another of its tech's jobs.
-- messaging.notifications.remind_for holds the job time a job_reminder reminds of; the sweep
-- reminds once per job, tech and time.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

create function pg_temp.id(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000204' || n)::uuid
$$;
-- A clock time on a day three days ahead, for the overlap jobs.
create function pg_temp.at(clock text) returns timestamptz language sql stable as $$
  select date_trunc('day', now()) + interval '3 days' + clock::interval
$$;
create function pg_temp.soon(minutes integer) returns timestamptz language sql stable as $$
  select now() + make_interval(mins => minutes)
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Mike, Ann, Tia, Ben, Sam and Dan
-- are its techs. Every job uses customer f01.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(n), '+1555204' || p, now()
    from (values ('a00', '0000'), ('a01', '0001'), ('a02', '0002'), ('a03', '0003'),
                 ('a04', '0004'), ('a05', '0005'), ('a06', '0006')) u(n, p);
insert into identity.users (id, phone, name)
  select pg_temp.id(n), '+1555204' || p, name
    from (values ('a00', '0000', 'Olive'), ('a01', '0001', 'Mike'), ('a02', '0002', 'Ann'),
                 ('a03', '0003', 'Tia'), ('a04', '0004', 'Ben'), ('a05', '0005', 'Sam'),
                 ('a06', '0006', 'Dan')) u(n, p, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('b0a'), 'Key Pro', 'UTC', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('d0a'), pg_temp.id('b0a'), 'owner', 'Owner'),
  (pg_temp.id('d0e'), pg_temp.id('b0a'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b0a'), pg_temp.id('d0a'), key from identity.permissions
  union all
  select pg_temp.id('b0a'), pg_temp.id('d0e'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id('b0a'), pg_temp.id(n), pg_temp.id(case when n = 'a00' then 'd0a' else 'd0e' end), true
    from unnest(array['a00', 'a01', 'a02', 'a03', 'a04', 'a05', 'a06']) n;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields) values
  (pg_temp.id('e30'), pg_temp.id('b0a'), 'car_lockout', 'Car lockout', 'car', 30, '[]'),
  (pg_temp.id('e60'), pg_temp.id('b0a'), 'rekey', 'Rekey', 'key', 60, '[]');
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('b0a'), '+15552049999', 'Carla', '1 Main St', 1);

-- Overlap jobs, day three days ahead, 60 minutes unless said. Mike (a01):
-- c01 X 16:00 | c02 Y 18:00 | c03 on the way 20:30 | c04 arrived 21:30 | c05 T 10:00 (30 min)
-- c06 N 10:30 | c07 W 19:00 and c12 19:30 (already overlap) | c08 Z 22:30 | c09 done 12:00
-- c0a canceled 12:00 | c0b deleted 12:00 | c0c V 23:00.
-- No tech: c0d new 05:00 | c0e offered 05:00. Olive holds c0f 08:00 and c10 09:00. Dan: c11 14:00.
-- Reminder jobs, 30 minutes, now + 20 minutes: c20 Ann | c21 Tia | c22 Ben | c23 Sam.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address,
                       scheduled_at, created_by, updated_at, deleted_at)
  select pg_temp.id(j.n), pg_temp.id('b0a'), pg_temp.id('f01'), pg_temp.id(j.type), j.status,
         case when j.tech is not null then pg_temp.id(j.tech) end, '1 Main St', j.scheduled,
         pg_temp.id('a00'), '2026-01-01T00:00:00Z', j.deleted
    from (values
      ('c01', 'e60', 'accepted', 'a01', pg_temp.at('16:00'), null::timestamptz),
      ('c02', 'e60', 'accepted', 'a01', pg_temp.at('18:00'), null),
      ('c03', 'e60', 'on_the_way', 'a01', pg_temp.at('20:30'), null),
      ('c04', 'e60', 'arrived', 'a01', pg_temp.at('21:30'), null),
      ('c05', 'e30', 'accepted', 'a01', pg_temp.at('10:00'), null),
      ('c06', 'e60', 'accepted', 'a01', pg_temp.at('10:30'), null),
      ('c07', 'e60', 'accepted', 'a01', pg_temp.at('19:00'), null),
      ('c12', 'e60', 'accepted', 'a01', pg_temp.at('19:30'), null),
      ('c08', 'e60', 'accepted', 'a01', pg_temp.at('22:30'), null),
      ('c09', 'e60', 'done', 'a01', pg_temp.at('12:00'), null),
      ('c0a', 'e60', 'canceled', 'a01', pg_temp.at('12:00'), null),
      ('c0b', 'e60', 'accepted', 'a01', pg_temp.at('12:00'), now()),
      ('c0c', 'e60', 'accepted', 'a01', pg_temp.at('23:00'), null),
      ('c0d', 'e60', 'new', null, pg_temp.at('05:00'), null),
      ('c0e', 'e60', 'offered', null, pg_temp.at('05:00'), null),
      ('c0f', 'e60', 'accepted', 'a00', pg_temp.at('08:00'), null),
      ('c10', 'e60', 'accepted', 'a00', pg_temp.at('09:00'), null),
      ('c11', 'e60', 'accepted', 'a06', pg_temp.at('14:00'), null),
      ('c20', 'e30', 'accepted', 'a02', pg_temp.soon(20), null),
      ('c21', 'e30', 'accepted', 'a03', pg_temp.soon(20), null),
      ('c22', 'e30', 'accepted', 'a04', pg_temp.soon(20), null),
      ('c23', 'e30', 'accepted', 'a05', pg_temp.soon(20), null)
    ) as j (n, type, status, tech, scheduled, deleted);
-- Sam turned job_reminder off in Key Pro.
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.id('b0a'), pg_temp.id('a05'), 'job_reminder', false);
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
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- Olive edits job n (three arguments: allow_overlap left out, so false).
create function pg_temp.edit(n text, changes jsonb) returns jsonb language sql as $$
  select jobs.edit_job(pg_temp.id('b0a'), pg_temp.id(n), changes)
$$;
-- Olive edits job n with allow_overlap. Answers {error: sqlstate} when the call fails.
create function pg_temp.edit_allowing(n text, changes jsonb, allow boolean) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select jobs.edit_job($1, $2, $3, $4)' into answer
    using pg_temp.id('b0a'), pg_temp.id(n), changes, allow;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.move(n text, at timestamptz) returns jsonb language sql as $$
  select pg_temp.edit(n, jsonb_build_object('scheduled_at', at))
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.row_of(n text) returns jobs.jobs language sql security definer as $$
  select * from jobs.jobs where id = pg_temp.id(n)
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
-- The times job n's reminders remind of, oldest first; null when the column is missing.
create function pg_temp.reminder_times(n text) returns timestamptz[] language plpgsql security definer as $$
declare
  found timestamptz[];
begin
  execute 'select array_agg(remind_for order by remind_for) from messaging.notifications
            where job_id = $1 and category = ''job_reminder''' into found using pg_temp.id(n);
  return found;
exception when others then
  return null;
end
$$;
-- True when this connection holds the tech's time lock (the key assign and accept use).
create function pg_temp.holds_lock(tech uuid) returns boolean language sql as $$
  select exists (
    select 1 from pg_locks l,
           pg_catalog.hashtextextended('jobs.tech_time:' || pg_temp.id('b0a') || ':' || tech, 0) k
     where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
       and l.classid::bigint = (k >> 32) & 4294967295 and l.objid::bigint = k & 4294967295)
$$;

create temp table answers (name text, answer jsonb);
grant all on answers to jovi_api;

-- Overlap (database)

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('y_busy', pg_temp.move('c02', pg_temp.at('16:30')));
reset role;
select results_eq(
  $$select (select answer from answers where name = 'y_busy'), (pg_temp.row_of('c02')).scheduled_at,
           pg_temp.changed_notes('c02')$$,
  $$values (jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', jsonb_build_array(pg_temp.id('c01'))),
            pg_temp.at('18:00'), 0)$$,
  'Given Mike holds accepted job X at 16:00 (60 min) and accepted job Y at 18:00, when the owner moves Y to 16:30 without `allow_overlap`, then the answer is `tech_busy` with X in `busy_job_ids`, Y keeps its time and no notification is written'
);
select results_eq(
  $$select (pg_temp.row_of('c02')).updated_at = '2026-01-01T00:00:00Z', pg_temp.updates_of('c02')$$,
  $$values (true, 0)$$,
  'Given an edit answered `tech_busy`, when it ends, then nothing changed: no `updated_at` change, no audit row'
);

-- Dan's notes edit changes neither time nor job type.
select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('dan_notes', pg_temp.edit('c11', '{"notes": "Side gate"}'));
reset role;
select ok(
  pg_temp.holds_lock(pg_temp.id('a01'))
    and (select answer ->> 'outcome' from answers where name = 'dan_notes') = 'edited'
    and not pg_temp.holds_lock(pg_temp.id('a06')),
  'Given a taken job''s time or job type changes, when the edit runs, then it holds the tech''s time lock (`dispatch.lock_tech_time`, same key as assign and accept) until commit; an edit that changes neither takes no tech lock'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('y_anyway', pg_temp.edit_allowing('c02', jsonb_build_object('scheduled_at', pg_temp.at('16:30')), true));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'y_anyway'),
           (pg_temp.row_of('c02')).scheduled_at, pg_temp.changed_notes('c02')$$,
  $$values ('edited', pg_temp.at('16:30'), 1)$$,
  'Given the same edit with `allow_overlap` true, when it runs, then Y is moved, the tech gets one `job_changed` notification, and the answer is `edited`'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('on_the_way', pg_temp.move('c03', pg_temp.at('16:00'))),
  ('arrived', pg_temp.move('c04', pg_temp.at('16:00')));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'on_the_way'),
           (select answer ->> 'outcome' from answers where name = 'arrived'),
           (pg_temp.row_of('c03')).scheduled_at, (pg_temp.row_of('c04')).scheduled_at$$,
  $$values ('tech_busy', 'tech_busy', pg_temp.at('20:30'), pg_temp.at('21:30'))$$,
  'Given Mike''s job Y on the way or arrived, when the owner moves it over X without `allow_overlap`, then the answer is `tech_busy`'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('longer', pg_temp.edit('c05', jsonb_build_object('job_type_id', pg_temp.id('e60'), 'custom_fields', '{}'::jsonb)));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'longer'),
           (select answer -> 'busy_job_ids' from answers where name = 'longer'),
           (pg_temp.row_of('c05')).job_type_id$$,
  $$values ('tech_busy', jsonb_build_array(pg_temp.id('c06')), pg_temp.id('e30'))$$,
  'Given a taken job, when the owner changes its job type to one whose length reaches into the tech''s next job, then the answer is `tech_busy` (the time window changed)'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('other_fields', pg_temp.edit('c07', '{"address": "2 Oak St", "notes": "Dog", "urgent": true, "quoted_price_cents": 9900}'));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'other_fields'),
           (pg_temp.row_of('c07')).address, (pg_temp.row_of('c07')).quoted_price_cents$$,
  $$values ('edited', '2 Oak St', 9900)$$,
  'Given a taken job that already overlaps, when the owner edits only its address, notes, urgent or price, then no overlap check runs and the edit saves'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('touching', pg_temp.move('c08', pg_temp.at('15:00')));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'touching'), (pg_temp.row_of('c08')).scheduled_at$$,
  $$values ('edited', pg_temp.at('15:00'))$$,
  'Given Y is moved so its end touches X''s start, when it runs, then it is not an overlap (same rule as assign)'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('over_closed', pg_temp.move('c0c', pg_temp.at('12:00')));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'over_closed'), (pg_temp.row_of('c0c')).scheduled_at$$,
  $$values ('edited', pg_temp.at('12:00'))$$,
  'Given X is done, canceled or deleted, when Y is moved over it, then it is not an overlap'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values
  ('new', pg_temp.move('c0d', pg_temp.at('16:00'))),
  ('offered', pg_temp.move('c0e', pg_temp.at('16:00')));
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from answers where name = 'new'),
           (select answer ->> 'outcome' from answers where name = 'offered'),
           (pg_temp.row_of('c0d')).scheduled_at, (pg_temp.row_of('c0e')).scheduled_at$$,
  $$values ('edited', 'edited', pg_temp.at('16:00'), pg_temp.at('16:00'))$$,
  'Given a new or offered job (no tech), when its time moves, then no overlap check runs'
);

select pg_temp.as_caller(pg_temp.id('a00'));
insert into answers values ('own', pg_temp.move('c10', pg_temp.at('08:30')));
reset role;
select results_eq(
  $$select (select answer from answers where name = 'own'), (pg_temp.row_of('c10')).scheduled_at$$,
  $$values (jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', jsonb_build_array(pg_temp.id('c0f'))),
            pg_temp.at('09:00'))$$,
  'Given the owner holds a job ("I''ll take it"), when they move it over another job they hold, then the answer is `tech_busy` (same as assign to self)'
);

-- Reminder (database)

-- Before the first sweep: Tia's c21 moves away before it was reminded; Sam's c23 moves.
select pg_temp.as_caller(pg_temp.id('a00'));
select pg_temp.move('c21', pg_temp.soon(60));
select pg_temp.move('c23', pg_temp.soon(25));
select pg_temp.as_system();
insert into answers values ('sweep1', messaging.remind_scheduled_jobs(30, 100));
reset role;
create temp table after_sweep1 as select pg_temp.reminders('c21') as c21;

-- Ann's c20 moves later; Ben's c22 moves away and back; Tia's c21 comes into the window.
select pg_temp.as_caller(pg_temp.id('a00'));
select pg_temp.move('c20', pg_temp.soon(25));
select pg_temp.move('c22', pg_temp.soon(90));
select pg_temp.move('c22', pg_temp.soon(20));
select pg_temp.move('c21', pg_temp.soon(28));
select pg_temp.as_system();
insert into answers values ('sweep2', messaging.remind_scheduled_jobs(30, 100));
reset role;
create temp table after_sweep2 as select pg_temp.reminders('c20') as c20;
select pg_temp.as_system();
insert into answers values ('sweep3', messaging.remind_scheduled_jobs(30, 100));
reset role;

select results_eq(
  $$select (select c20 from after_sweep2), pg_temp.reminder_times('c20')$$,
  $$values (2, array[pg_temp.soon(20), pg_temp.soon(25)])$$,
  'Given an accepted job whose reminder was already sent, when the owner moves its time later and the sweep runs 30 minutes or less before the new time, then the tech gets one new `job_reminder` notification for the new time'
);
select results_eq(
  $$select pg_temp.reminders('c20'),
           pg_temp.fails_with(format($i$insert into messaging.notifications (business_id, user_id, category, job_id, remind_for)
                                       values (%L, %L, 'job_reminder', %L, %L)$i$,
                                     pg_temp.id('b0a'), pg_temp.id('a02'), pg_temp.id('c20'), pg_temp.soon(25)),
                              '23505')$$,
  $$values (2, true)$$,
  'Given that moved job, when the sweep runs again, or two sweeps run at once, then no second reminder for the new time is made'
);
select results_eq(
  $$select (select c21 from after_sweep1), pg_temp.reminders('c21'), pg_temp.reminder_times('c21')$$,
  $$values (0, 1, array[pg_temp.soon(28)])$$,
  'Given an accepted job whose reminder was not sent yet, when the owner moves its time, then the sweep reminds 30 minutes before the new time, once, and not before the old time'
);
select results_eq(
  $$select pg_temp.reminders('c22'), pg_temp.reminder_times('c22')$$,
  $$values (1, array[pg_temp.soon(20)])$$,
  'Given a job that was reminded at a time, moved away and moved back to that time, when the sweep runs, then no second reminder for that same time is made'
);
select is(pg_temp.reminders('c23'), 0,
  'Given the tech turned `job_reminder` off in that business, when the moved job''s sweep runs, then no reminder is made');

select ok(
  pg_temp.fails_with(format($i$insert into messaging.notifications (business_id, user_id, category, job_id)
                                values (%L, %L, 'job_reminder', %L)$i$,
                              pg_temp.id('b0a'), pg_temp.id('a06'), pg_temp.id('c11')), '23514')
    and pg_temp.fails_with(format($i$insert into messaging.notifications (business_id, user_id, category, job_id, remind_for)
                                    values (%L, %L, 'job_changed', %L, now())$i$,
                                  pg_temp.id('b0a'), pg_temp.id('a06'), pg_temp.id('c11')), '23514')
    and (pg_temp.reminder_times('c21'))[1] = (pg_temp.row_of('c21')).scheduled_at,
  'Given a reminder row, when it is saved, then it holds the job time it reminds of; any other category holds none (check constraint)'
);

-- Permissions

select ok(
  (select bool_and(pg_temp.fails_with(
     format($q$set local role %I; select jobs.tech_busy_job_ids_at(%L, %L, %L, now(), 60)$q$,
            r, pg_temp.id('b0a'), pg_temp.id('a01'), pg_temp.id('c01')), '42501')
     and pg_temp.fails_with(
     format($q$set local role %I; select dispatch.lock_tech_time(%L, %L)$q$,
            r, pg_temp.id('b0a'), pg_temp.id('a01')), '42501'))
     from unnest(array['jovi_api', 'authenticated', 'anon']) r),
  'Given a person other than the jobs and dispatch functions, when they call the new overlap helper or `dispatch.lock_tech_time` directly (`jovi_api`, `authenticated`, `anon`), then the database refuses'
);

select pg_temp.as_caller(pg_temp.id('a02'));
insert into answers values ('ann_page', messaging.notifications_page(null, null, null, 25));
reset role;
select results_eq(
  $$select count(*) > 0,
           bool_and(array(select jsonb_object_keys(n) order by 1)
                    = array['amount_cents', 'business_id', 'business_name', 'category', 'created_at',
                            'id', 'job', 'job_change', 'job_id', 'job_number', 'job_title', 'read_at', 'tax_cents',
                            'user_id'])
      from answers a, jsonb_array_elements(a.answer -> 'notifications') n
     where a.name = 'ann_page' and n ->> 'category' = 'job_reminder'$$,
  $$values (true, true)$$,
  'Given a tech, when they read their notifications, then a reminder row shows as before (the new time column is not in the answer)'
);

-- Reminders sent before this change: rows without remind_for, written with the check set
-- aside, then the migration's backfill step run again (customer_re_erase.sql precedent).
-- Dan's c24 is scheduled soon and c25 is a "now" job (no time); both were reminded before.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address,
                       scheduled_at, created_by, created_at)
  values (pg_temp.id('c24'), pg_temp.id('b0a'), pg_temp.id('f01'), pg_temp.id('e30'), 'accepted',
          pg_temp.id('a06'), '1 Main St', pg_temp.soon(15), pg_temp.id('a00'), now()),
         (pg_temp.id('c25'), pg_temp.id('b0a'), pg_temp.id('f01'), pg_temp.id('e30'), 'accepted',
          pg_temp.id('a06'), '1 Main St', null, pg_temp.id('a00'), '2026-06-01T00:00:00Z');
do $$
declare
  rule text;
begin
  for rule in select c.conname from pg_constraint c
               where c.conrelid = 'messaging.notifications'::regclass and c.contype = 'c'
                 and pg_get_constraintdef(c.oid) like '%remind_for%'
  loop
    execute format('alter table messaging.notifications drop constraint %I', rule);
  end loop;
end
$$;
insert into messaging.notifications (business_id, user_id, category, job_id) values
  (pg_temp.id('b0a'), pg_temp.id('a06'), 'job_reminder', pg_temp.id('c24')),
  (pg_temp.id('b0a'), pg_temp.id('a06'), 'job_reminder', pg_temp.id('c25'));
create function pg_temp.backfilled() returns boolean language plpgsql as $$
begin
  perform messaging.backfill_reminder_times();
  return true;
exception when others then
  return false;
end
$$;
create temp table backfill as select pg_temp.backfilled() as ran;
select pg_temp.as_system();
insert into answers values ('sweep4', messaging.remind_scheduled_jobs(30, 100));
reset role;
select results_eq(
  $$select (select ran from backfill), pg_temp.reminder_times('c24'), pg_temp.reminder_times('c25'),
           pg_temp.reminders('c24')$$,
  $$values (true, array[pg_temp.soon(15)], array['2026-06-01T00:00:00Z'::timestamptz], 1)$$,
  'Given reminders sent before this change, when the migration runs, then each keeps the job''s time, so no job gets a second reminder for a time it was already reminded of'
);

select ok(
  not exists (select 1 from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r
               where case when to_regprocedure('messaging.backfill_reminder_times()') is null then true
                          else has_function_privilege(r, 'messaging.backfill_reminder_times()', 'execute') end),
  'and the backfill step is granted to no one'
);

select * from finish();
rollback;
