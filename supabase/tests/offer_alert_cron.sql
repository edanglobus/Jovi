-- B93 acceptance: offer alert and job reminder sweeps in pg_cron, pushes through the outbox.
-- Spec: agent-os/specs/2026-12-15-0724-offer-alert-cron
-- The cron job runs the wrappers as the database owner; no API role may call them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Olive owns Key Pro (Ann is a tech there);
-- Bob owns Bob Locks (Dan is a tech there).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000093a0', '+15550009310', now()),
  ('00000000-0000-0000-0000-0000000093a1', '+15550009311', now()),
  ('00000000-0000-0000-0000-0000000093b0', '+15550009320', now()),
  ('00000000-0000-0000-0000-0000000093b1', '+15550009321', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000093a0', '+15550009310', 'Olive'),
  ('00000000-0000-0000-0000-0000000093a1', '+15550009311', 'Ann'),
  ('00000000-0000-0000-0000-0000000093b0', '+15550009320', 'Bob'),
  ('00000000-0000-0000-0000-0000000093b1', '+15550009321', 'Dan');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000930a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000930b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000093ad', '00000000-0000-0000-0000-00000000930a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000093ae', '00000000-0000-0000-0000-00000000930a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000093bd', '00000000-0000-0000-0000-00000000930b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000093be', '00000000-0000-0000-0000-00000000930b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000930a'::uuid, '00000000-0000-0000-0000-0000000093ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000930b', '00000000-0000-0000-0000-0000000093bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000930a', '00000000-0000-0000-0000-0000000093ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000930b', '00000000-0000-0000-0000-0000000093be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  ('00000000-0000-0000-0000-00000000930a', '00000000-0000-0000-0000-0000000093a0', '00000000-0000-0000-0000-0000000093ad', null, true),
  ('00000000-0000-0000-0000-00000000930a', '00000000-0000-0000-0000-0000000093a1', '00000000-0000-0000-0000-0000000093ae', 30, true),
  ('00000000-0000-0000-0000-00000000930b', '00000000-0000-0000-0000-0000000093b0', '00000000-0000-0000-0000-0000000093bd', null, true),
  ('00000000-0000-0000-0000-00000000930b', '00000000-0000-0000-0000-0000000093b1', '00000000-0000-0000-0000-0000000093be', 30, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000093e1', '00000000-0000-0000-0000-00000000930a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000093e3', '00000000-0000-0000-0000-00000000930b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000093f1', '00000000-0000-0000-0000-00000000930a', '+15551119322', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000093f3', '00000000-0000-0000-0000-00000000930b', '+15553339344', null, null, 1);
-- Key Pro offered jobs c1 (late), c2 (fresh), c3 (late, for quiet hours); Bob Locks offered d1 (late).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status)
  select ('00000000-0000-0000-0000-0000000093' || n)::uuid, '00000000-0000-0000-0000-00000000930a',
         '00000000-0000-0000-0000-0000000093f1', '00000000-0000-0000-0000-0000000093e1', '1 Main St',
         '00000000-0000-0000-0000-0000000093a0', 'offered'
    from unnest(array['c1', 'c2', 'c3']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status)
  values ('00000000-0000-0000-0000-0000000093d1', '00000000-0000-0000-0000-00000000930b',
          '00000000-0000-0000-0000-0000000093f3', '00000000-0000-0000-0000-0000000093e3', '9 Elm St',
          '00000000-0000-0000-0000-0000000093b0', 'offered');
-- r1: accepted by Ann, due in 20 minutes.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, scheduled_at)
  values ('00000000-0000-0000-0000-0000000093e9', '00000000-0000-0000-0000-00000000930a',
          '00000000-0000-0000-0000-0000000093f1', '00000000-0000-0000-0000-0000000093e1', '1 Main St',
          '00000000-0000-0000-0000-0000000093a0', 'accepted', '00000000-0000-0000-0000-0000000093a1',
          now() + interval '20 minutes');

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000093' || n)::uuid
$$;
create function pg_temp.person(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000093' || n)::uuid
$$;
-- An offer sent this many minutes ago.
create function pg_temp.offer(job text, tech text, minutes int) returns void language sql as $$
  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, sent_at)
  select j.business_id, j.id, pg_temp.person(offer.tech), j.created_by,
         now() - make_interval(mins => offer.minutes)
    from jobs.jobs j where j.id = pg_temp.job(offer.job)
$$;
-- NotificationSaved outbox rows for a job.
create function pg_temp.outbox_for(job text) returns bigint language sql as $$
  select count(*) from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(outbox_for.job)::text
$$;
create function pg_temp.notes(job text, category text) returns bigint language sql as $$
  select count(*) from messaging.notifications n
   where n.job_id = pg_temp.job(notes.job) and n.category = notes.category
$$;
-- Runs a statement as a role; answers the SQLSTATE it fails with, 'missing' when the function is
-- not there yet, 'ok' when it runs.
create function pg_temp.state_as(r text, stmt text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.person('a0'), 'role', r)::text, true);
  execute format('set local role %I', r);
  execute stmt;
  reset role;
  return 'ok';
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;
create temp table answers (name text primary key, answer text);
grant all on answers to public;

-- c1: newest offer 6 minutes ago. c2: 4 minutes ago. d1: late in the other business.
select pg_temp.offer('c1', 'a1', 6);
select pg_temp.offer('c2', 'a1', 4);
select pg_temp.offer('d1', 'b1', 6);

insert into answers select 'first', messaging.sweep_offer_alerts()::text;

select results_eq(
  $$select n.user_id, n.job_id, n.category, o.payload @> jsonb_build_object(
           'notificationId', n.id, 'userId', n.user_id, 'jobId', n.job_id, 'category', n.category)
      from messaging.notifications n
      join platform.outbox o on o.name = 'NotificationSaved' and o.payload ->> 'notificationId' = n.id::text
     where n.job_id = pg_temp.job('c1') and n.category = 'job_not_taken'$$,
  $$values (pg_temp.person('a0'), pg_temp.job('c1'), 'job_not_taken', true)$$,
  'Given an offered job whose newest offer was sent 6 minutes ago, when messaging.sweep_offer_alerts() runs, then each owner gets one job_not_taken and one NotificationSaved outbox row with that notification''s id, user, job and category'
);

select is(
  pg_temp.notes('c2', 'job_not_taken') || '/' || pg_temp.outbox_for('c2'), '0/0',
  'Given an offered job whose newest offer was sent 4 minutes ago, when the sweep runs, then no alert and no outbox row'
);

select messaging.sweep_offer_alerts();
select is(
  pg_temp.notes('c1', 'job_not_taken') || '/' || pg_temp.outbox_for('c1'), '1/1',
  'Given a job already alerted, when the sweep runs again, then no new notification and no new outbox row'
);

-- Olive is in quiet hours now; c3 is late and not urgent.
insert into messaging.quiet_hours (business_id, user_id, starts, ends)
  values ('00000000-0000-0000-0000-00000000930a', pg_temp.person('a0'),
          date_trunc('minute', now() at time zone 'America/New_York')::time - interval '90 minutes',
          date_trunc('minute', now() at time zone 'America/New_York')::time + interval '450 minutes');
select pg_temp.offer('c3', 'a1', 6);
select messaging.sweep_offer_alerts();
select is(
  pg_temp.notes('c3', 'job_not_taken') || '/' || pg_temp.outbox_for('c3'), '1/0',
  'Given an owner in quiet hours (job not urgent), when the sweep runs, then they get the center row and no outbox row'
);

select is(
  (select count(*) from messaging.notifications n
    join platform.outbox o on o.payload ->> 'notificationId' = n.id::text
   where n.job_id = pg_temp.job('d1') and o.business_id = n.business_id
     and n.business_id = '00000000-0000-0000-0000-00000000930b')
  || '/' || (select count(*) from platform.outbox o
    join messaging.notifications n on o.payload ->> 'notificationId' = n.id::text
   where o.business_id <> n.business_id),
  '1/0',
  'Given two businesses with late offered jobs, when the sweep runs, then each outbox row carries the business of its notification'
);

select is(
  (select answer from answers where name = 'first'), '2',
  'Given the sweep runs, when it finishes, then it answers how many alerts it wrote'
);

-- Job reminder sweep
select messaging.sweep_job_reminders();
select is(
  (select count(*) from messaging.notifications n
     where n.job_id = pg_temp.job('e9') and n.category = 'job_reminder' and n.user_id = pg_temp.person('a1'))
  || '/' || pg_temp.outbox_for('e9'),
  '1/1',
  'Given an accepted job scheduled in 20 minutes, when messaging.sweep_job_reminders() runs, then its tech gets one job_reminder and one NotificationSaved outbox row'
);

select messaging.sweep_job_reminders();
select is(
  pg_temp.notes('e9', 'job_reminder') || '/' || pg_temp.outbox_for('e9'), '1/1',
  'Given a job already reminded, when the reminder sweep runs again, then no new notification and no new outbox row'
);

-- Schedule
select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job where jobname = 'alert-unanswered-offers'$$,
  $$values ('alert-unanswered-offers', '* * * * *', 'select messaging.sweep_offer_alerts()')$$,
  'Given the migrations ran, when cron.job is read, then alert-unanswered-offers runs select messaging.sweep_offer_alerts() every minute (* * * * *)'
);
select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job where jobname = 'remind-scheduled-jobs'$$,
  $$values ('remind-scheduled-jobs', '* * * * *', 'select messaging.sweep_job_reminders()')$$,
  'Given the migrations ran, when cron.job is read, then remind-scheduled-jobs runs select messaging.sweep_job_reminders() every minute'
);

-- Permissions
select is(
  (select string_agg(pg_temp.state_as(r, f), ',' order by r, f)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r,
          unnest(array['select messaging.sweep_offer_alerts()', 'select messaging.sweep_job_reminders()']) f),
  repeat('42501,', 7) || '42501',
  'Given anon, authenticated, service_role or jovi_api, when they call messaging.sweep_offer_alerts() or messaging.sweep_job_reminders(), then it is refused (42501)'
);

select is(
  (select count(*) from platform.outbox o
     where o.payload ->> 'userId' = pg_temp.person('a0')::text
       and (o.business_id <> '00000000-0000-0000-0000-00000000930a'
            or not exists (select 1 from jobs.jobs j where j.id = (o.payload ->> 'jobId')::uuid
                              and j.business_id = o.business_id)))
  || '/' || (select count(*) from platform.outbox where payload ->> 'userId' = pg_temp.person('a0')::text),
  -- Olive's rows: c1 pushed, c3 held by quiet hours (no outbox row), so one outbox row.
  '0/1',
  'Given owners of business A and B, when the sweep runs, then A''s owner gets alerts and outbox rows only for A''s jobs'
);

select * from finish();
rollback;
