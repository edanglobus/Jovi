-- B75 acceptance: quiet hours (only urgent pushes) and unavailable techs (no new offers).
-- Spec: agent-os/specs/2026-12-14-2350-quiet-hours
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- There is no clock to set, so "at 23:30 there" is a window around the business's local now()
-- (inside: it began 90 minutes ago and lasts 9 hours; outside: it begins in 2 hours).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Fixtures, written as the database owner. Olive owns Key Pro (Los Angeles); Ann, Dan and Eve
-- are its techs; Hal is in the office (no job.accept). Bob owns Bob Locks; Dan is a tech there too.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000075a0', '+15550007510', now()),
  ('00000000-0000-0000-0000-0000000075a1', '+15550007511', now()),
  ('00000000-0000-0000-0000-0000000075a3', '+15550007513', now()),
  ('00000000-0000-0000-0000-0000000075a4', '+15550007514', now()),
  ('00000000-0000-0000-0000-0000000075a5', '+15550007515', now()),
  ('00000000-0000-0000-0000-0000000075b0', '+15550007520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000075a0', '+15550007510', 'Olive'),
  ('00000000-0000-0000-0000-0000000075a1', '+15550007511', 'Ann'),
  ('00000000-0000-0000-0000-0000000075a3', '+15550007513', 'Dan'),
  ('00000000-0000-0000-0000-0000000075a4', '+15550007514', 'Eve'),
  ('00000000-0000-0000-0000-0000000075a5', '+15550007515', 'Hal'),
  ('00000000-0000-0000-0000-0000000075b0', '+15550007520', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000750a', 'Key Pro', 'America/Los_Angeles', 40),
  ('00000000-0000-0000-0000-00000000750b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000075ad', '00000000-0000-0000-0000-00000000750a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000075ae', '00000000-0000-0000-0000-00000000750a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000075af', '00000000-0000-0000-0000-00000000750a', 'office', 'Office'),
  ('00000000-0000-0000-0000-0000000075bd', '00000000-0000-0000-0000-00000000750b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000075be', '00000000-0000-0000-0000-00000000750b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000750a'::uuid, '00000000-0000-0000-0000-0000000075ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075af', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a0', '00000000-0000-0000-0000-0000000075ad', null),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a1', '00000000-0000-0000-0000-0000000075ae', 30),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a3', '00000000-0000-0000-0000-0000000075ae', null),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a4', '00000000-0000-0000-0000-0000000075ae', null),
  ('00000000-0000-0000-0000-00000000750a', '00000000-0000-0000-0000-0000000075a5', '00000000-0000-0000-0000-0000000075af', null),
  ('00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075b0', '00000000-0000-0000-0000-0000000075bd', null),
  ('00000000-0000-0000-0000-00000000750b', '00000000-0000-0000-0000-0000000075a3', '00000000-0000-0000-0000-0000000075be', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000075e1', '00000000-0000-0000-0000-00000000750a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000075e3', '00000000-0000-0000-0000-00000000750b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000075f1', '00000000-0000-0000-0000-00000000750a', '+15551117522', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000075f3', '00000000-0000-0000-0000-00000000750b', '+15553337544', null, null, 1);
-- Key Pro jobs c1..c9; c2 and c5 are urgent. c4 and c5 are Olive's own, accepted, due in 30 min.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent)
  select ('00000000-0000-0000-0000-0000000075' || n)::uuid, '00000000-0000-0000-0000-00000000750a',
         '00000000-0000-0000-0000-0000000075f1', '00000000-0000-0000-0000-0000000075e1', '1 Main St',
         '00000000-0000-0000-0000-0000000075a0', n = 'c2'
    from unnest(array['c1', 'c2', 'c3', 'c6', 'c7', 'c8', 'c9']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent,
                       status, tech_id, scheduled_at)
  select ('00000000-0000-0000-0000-0000000075' || n)::uuid, '00000000-0000-0000-0000-00000000750a',
         '00000000-0000-0000-0000-0000000075f1', '00000000-0000-0000-0000-0000000075e1', '1 Main St',
         '00000000-0000-0000-0000-0000000075a0', n = 'c5', 'accepted',
         '00000000-0000-0000-0000-0000000075a0', now() + interval '30 minutes'
    from unnest(array['c4', 'c5']) n;
-- Bob Locks jobs b1 and b2.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000075' || n)::uuid, '00000000-0000-0000-0000-00000000750b',
         '00000000-0000-0000-0000-0000000075f3', '00000000-0000-0000-0000-0000000075e3', '9 Elm St',
         '00000000-0000-0000-0000-0000000075b0'
    from unnest(array['b1', 'b2']) n;

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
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
-- Any error counts: a check constraint or a raise both refuse.
create function pg_temp.refuses(statement text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return true;
end
$$;
create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000075' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000750a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000750b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a3'::uuid $$;
create function pg_temp.eve() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a4'::uuid $$;
create function pg_temp.hal() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075a5'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000075b0'::uuid $$;
-- Key Pro's wall clock now, to the minute.
create function pg_temp.local_now() returns time language sql as $$
  select date_trunc('minute', now() at time zone 'America/Los_Angeles')::time
$$;
create function pg_temp.inside_start() returns time language sql as $$ select pg_temp.local_now() - interval '90 minutes' $$;
create function pg_temp.inside_end() returns time language sql as $$ select pg_temp.local_now() + interval '450 minutes' $$;
create function pg_temp.outside_start() returns time language sql as $$ select pg_temp.local_now() + interval '2 hours' $$;
create function pg_temp.outside_end() returns time language sql as $$ select pg_temp.local_now() + interval '11 hours' $$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;
-- The push flag a sender answered for one person and job.
create function pg_temp.push_of(answer_name text, person uuid, job uuid) returns boolean language sql as $$
  select (n ->> 'push')::boolean
    from answers, jsonb_array_elements(answer -> 'notifications') n
   where name = answer_name and n ->> 'user_id' = person::text and n ->> 'job_id' = job::text
$$;
-- Reads as the database owner, for checks while running as someone else.
create function pg_temp.sent(person uuid, category text, job uuid) returns bigint language sql security definer as $$
  select count(*) from messaging.notifications n
   where n.user_id = person and n.category = sent.category and n.job_id = sent.job
$$;
create function pg_temp.offered_to(job uuid) returns uuid[] language sql security definer as $$
  select coalesce(array_agg(o.tech_id order by o.tech_id), '{}') from dispatch.job_offers o where o.job_id = offered_to.job
$$;

-- Quiet hours: the window

select is(
  array[messaging.in_quiet_hours('22:00', '07:00', '22:00'), messaging.in_quiet_hours('22:00', '07:00', '23:59'),
        messaging.in_quiet_hours('22:00', '07:00', '06:59'), messaging.in_quiet_hours('22:00', '07:00', '07:00'),
        messaging.in_quiet_hours('22:00', '07:00', '21:59')],
  array[true, true, true, false, false],
  'Given quiet hours 22:00-07:00 and a local time, when the window is checked, then 22:00, 23:59 and 06:59 are inside and 07:00 and 21:59 are outside'
);

select is(
  array[messaging.in_quiet_hours('13:00', '15:00', '14:00'), messaging.in_quiet_hours('13:00', '15:00', '15:00'),
        messaging.in_quiet_hours('13:00', '15:00', '16:00')],
  array[true, false, false],
  'Given quiet hours 13:00-15:00, when the window is checked, then 14:00 is inside and 15:00 and 16:00 are outside'
);

-- Quiet hours: senders answer push

select pg_temp.as_caller(pg_temp.ann());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.inside_start(), pg_temp.inside_end());
select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c1'), array[pg_temp.ann(), pg_temp.dan()], null);
insert into answers values ('c1', messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c1')));
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c2'), array[pg_temp.ann()], null);
insert into answers values ('c2', messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c2')));
select pg_temp.as_caller(pg_temp.ann());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.outside_start(), pg_temp.outside_end());
select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c3'), array[pg_temp.ann()], null);
insert into answers values ('c3', messaging.notify_offers(pg_temp.key_pro(), pg_temp.job('c3')));
select pg_temp.as_owner();

select is(
  array[pg_temp.sent(pg_temp.ann(), 'job_offer', pg_temp.job('c1'))::int::text,
        pg_temp.push_of('c1', pg_temp.ann(), pg_temp.job('c1'))::text],
  array['1', 'false'],
  'Given a tech with quiet hours 22:00-07:00 in a business on America/Los_Angeles, when a non-urgent job offer is notified at 23:30 there, then the center gets the job_offer and it is answered with push false'
);

select is(
  pg_temp.push_of('c2', pg_temp.ann(), pg_temp.job('c2')), true,
  'Given the same quiet hours, when an urgent job offer is notified at 23:30 there, then it is answered with push true'
);

select is(
  pg_temp.push_of('c3', pg_temp.ann(), pg_temp.job('c3')), true,
  'Given the same quiet hours, when a non-urgent job offer is notified at 12:00 there, then it is answered with push true'
);

select is(
  pg_temp.push_of('c1', pg_temp.dan(), pg_temp.job('c1')), true,
  'Given a person with no quiet hours, when they are notified at any time, then push is true'
);

-- Dan is quiet in Key Pro only; Bob Locks (Chicago) offers him a job inside that window.
select pg_temp.as_caller(pg_temp.dan());
-- The window is built around now, so it holds now at any hour of the day.
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.inside_start(), pg_temp.inside_end());
select pg_temp.as_caller(pg_temp.bob());
select dispatch.send_offers(pg_temp.bob_locks(), pg_temp.job('b1'), array[pg_temp.dan()], null);
insert into answers values ('b1', messaging.notify_offers(pg_temp.bob_locks(), pg_temp.job('b1')));
select pg_temp.as_owner();

select is(
  pg_temp.push_of('b1', pg_temp.dan(), pg_temp.job('b1')), true,
  'Given quiet hours in business A only, when the person is notified in business B inside that window, then push is true'
);

-- Olive is quiet now. c1 (not urgent) and c2 (urgent) wait for an answer; c4 and c5 are hers, due soon.
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.inside_start(), pg_temp.inside_end());
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('alert', messaging.alert_unanswered_offers(0, 100));
insert into answers values ('remind', messaging.remind_scheduled_jobs(60, 100));
select pg_temp.as_owner();

select is(
  array[pg_temp.push_of('alert', pg_temp.olive(), pg_temp.job('c1')), pg_temp.push_of('alert', pg_temp.olive(), pg_temp.job('c2')),
        pg_temp.push_of('remind', pg_temp.olive(), pg_temp.job('c4')), pg_temp.push_of('remind', pg_temp.olive(), pg_temp.job('c5'))],
  array[false, true, false, true],
  'Given an owner inside quiet hours, when the unanswered offer alert or the job reminder is recorded for a non-urgent job, then the row is written with push false; for an urgent job, push true'
);

insert into messaging.settings (business_id, user_id, category, enabled)
  values (pg_temp.key_pro(), pg_temp.olive(), 'job_closed', false);
insert into answers values ('off_record',
  coalesce(to_jsonb((messaging.record(pg_temp.key_pro(), pg_temp.olive(), 'job_closed', pg_temp.job('c1'))).id), 'null'));

select is(
  array[(select answer from answers where name = 'off_record'), to_jsonb(pg_temp.sent(pg_temp.olive(), 'job_closed', pg_temp.job('c1')))],
  array['null'::jsonb, '0'],
  'Given a category turned off and quiet hours, when a notification of it is recorded, then nothing is written (off still wins)'
);

-- Quiet hours: read and set

select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('eve_set', messaging.set_quiet_hours(pg_temp.key_pro(), '22:00', '07:00'));
insert into answers values ('eve_read', messaging.quiet_hours_of(pg_temp.key_pro()));
insert into answers values ('eve_clear', messaging.set_quiet_hours(pg_temp.key_pro(), null, null));
insert into answers values ('eve_read_clear', messaging.quiet_hours_of(pg_temp.key_pro()));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'eve_set'), (select answer from answers where name = 'eve_read'),
        (select answer from answers where name = 'eve_clear'), (select answer from answers where name = 'eve_read_clear')],
  array['{"outcome": "ok", "quiet_hours": {"start": "22:00", "end": "07:00"}}'::jsonb,
        '{"outcome": "ok", "quiet_hours": {"start": "22:00", "end": "07:00"}}',
        '{"outcome": "ok", "quiet_hours": null}', '{"outcome": "ok", "quiet_hours": null}'],
  'Given a member, when they set quiet hours and read them, then they get the same times; set to null, they read null'
);

select ok(
  pg_temp.refuses($$select pg_temp.as_caller(pg_temp.eve()); select messaging.set_quiet_hours(pg_temp.key_pro(), '08:00', '08:00')$$),
  'Given start equal to end, when quiet hours are saved, then the database refuses'
);
select pg_temp.as_owner();

select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_bob_read', messaging.quiet_hours_of(pg_temp.bob_locks()));
insert into answers values ('ann_bob_set', messaging.set_quiet_hours(pg_temp.bob_locks(), '22:00', '07:00'));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'ann_bob_read'), (select answer from answers where name = 'ann_bob_set'),
        to_jsonb((select count(*) from messaging.quiet_hours where business_id = pg_temp.bob_locks()))],
  array['{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}', '0'],
  'Given a business the caller is not in, when they read or set quiet hours there, then the answer is not found and nothing is saved'
);

-- Availability

select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('eve_available', dispatch.availability_of(pg_temp.key_pro()));
select pg_temp.as_owner();

select is(
  (select answer from answers where name = 'eve_available'), '{"outcome": "ok", "available": true}'::jsonb,
  'Given a tech with no availability saved, when their availability is read, then it is available'
);

select pg_temp.as_caller(pg_temp.eve());
insert into answers values ('eve_off', dispatch.set_availability(pg_temp.key_pro(), false));
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('c6', dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c6'), null, null));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'eve_off'), to_jsonb(pg_temp.offered_to(pg_temp.job('c6')))],
  array['{"outcome": "ok", "available": false}'::jsonb, to_jsonb(array[pg_temp.ann(), pg_temp.dan()])],
  'Given a tech who turned availability off, when offers go to everyone, then they get none and the other techs do'
);

select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('c7', dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c7'), array[pg_temp.ann(), pg_temp.eve()], null));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'c7') ->> 'outcome', (select answer from answers where name = 'c7') -> 'tech_ids' ->> 0,
        cardinality(pg_temp.offered_to(pg_temp.job('c7')))::text],
  array['unavailable', pg_temp.eve()::text, '0'],
  'Given an unavailable tech picked by name, when offers are sent, then nothing is sent and the answer names that tech'
);

select pg_temp.as_caller(pg_temp.ann());
select dispatch.set_availability(pg_temp.key_pro(), false);
select pg_temp.as_caller(pg_temp.dan());
select dispatch.set_availability(pg_temp.key_pro(), false);
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('c8', dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c8'), null, null));
select pg_temp.as_owner();

select is(
  (select answer from answers where name = 'c8'), '{"outcome": "no_techs"}'::jsonb,
  'Given every other tech unavailable, when offers go to everyone, then the answer is no techs'
);

select pg_temp.as_caller(pg_temp.eve());
select dispatch.set_availability(pg_temp.key_pro(), true);
select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c9'), null, null);
select pg_temp.as_owner();

select is(
  pg_temp.offered_to(pg_temp.job('c9')), array[pg_temp.eve()],
  'Given a tech who turned availability on again, when offers go to everyone, then they get one'
);

select pg_temp.as_caller(pg_temp.bob());
select dispatch.send_offers(pg_temp.bob_locks(), pg_temp.job('b2'), null, null);
select pg_temp.as_owner();

select is(
  pg_temp.offered_to(pg_temp.job('b2')), array[pg_temp.dan()],
  'Given a tech unavailable in business A, when business B sends offers to everyone, then they get B''s offer'
);

-- Ann went unavailable after her c1 offer was sent.
insert into answers values ('ann_open', to_jsonb((select count(*) from dispatch.job_offers o
  where o.job_id = pg_temp.job('c1') and o.tech_id = pg_temp.ann() and o.answer is null)));
select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_accept', dispatch.accept_offer(pg_temp.key_pro(), pg_temp.job('c1')));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'ann_open'),
        (select answer -> 'outcome' from answers where name = 'ann_accept')],
  array['1'::jsonb, '"accepted"'],
  'Given a tech with an open offer, when they turn availability off, then the offer stays open and they can still accept it'
);

select ok(
  pg_temp.refuses($$select pg_temp.as_caller(pg_temp.hal()); select dispatch.set_availability(pg_temp.key_pro(), false)$$),
  'Given a caller without job.accept, when they set availability, then the database refuses'
);
select pg_temp.as_owner();

select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('ann_bob_avail', dispatch.availability_of(pg_temp.bob_locks()));
insert into answers values ('ann_bob_set_avail', dispatch.set_availability(pg_temp.bob_locks(), false));
select pg_temp.as_owner();

select is(
  array[(select answer from answers where name = 'ann_bob_avail'), (select answer from answers where name = 'ann_bob_set_avail'),
        to_jsonb((select count(*) from dispatch.availability where business_id = pg_temp.bob_locks()))],
  array['{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}', '0'],
  'Given a business the caller is not in, when they read or set availability there, then the answer is not found'
);

-- Database rules

select pg_temp.as_user(pg_temp.ann());
insert into answers values ('ann_rows', jsonb_build_array(
  (select count(*) from messaging.quiet_hours where user_id = pg_temp.ann()),
  (select count(*) from messaging.quiet_hours where user_id <> pg_temp.ann()),
  (select count(*) from dispatch.availability where tech_id = pg_temp.ann()),
  (select count(*) from dispatch.availability where tech_id <> pg_temp.ann())));
select pg_temp.as_owner();

select is(
  (select answer from answers where name = 'ann_rows'), '[1, 0, 1, 0]'::jsonb,
  'Given signed-in users, when they read messaging.quiet_hours and dispatch.availability directly, then they see only their own rows'
);

select ok(
  pg_temp.fails_with($$select pg_temp.as_user(pg_temp.ann());
    insert into messaging.quiet_hours (business_id, user_id, starts, ends)
    values (pg_temp.key_pro(), pg_temp.ann(), '01:00', '02:00')$$, '42501'),
  'Given a signed-in user, when they write messaging.quiet_hours directly, then they can''t'
);
select pg_temp.as_owner();

select ok(
  pg_temp.fails_with($$select pg_temp.as_user(pg_temp.ann());
    update dispatch.availability set available = true where tech_id = pg_temp.ann()$$, '42501'),
  'Given a signed-in user, when they write dispatch.availability directly, then they can''t'
);
select pg_temp.as_owner();

select is(
  array[(select count(*) > 0 from audit.log where table_name = 'messaging.quiet_hours' and business_id = pg_temp.key_pro()),
        (select count(*) > 0 from audit.log where table_name = 'dispatch.availability' and business_id = pg_temp.key_pro())],
  array[true, true],
  'Given quiet hours and availability saved, when the audit log is read, then both changes are there'
);

select is(
  array(select has_function_privilege(r, f, 'execute')
          from unnest(array['messaging.quiet_hours_of(uuid)', 'messaging.set_quiet_hours(uuid, time, time)',
                            'dispatch.availability_of(uuid)', 'dispatch.set_availability(uuid, boolean)']) f
          cross join unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r
         order by f, r),
  array[false, false, true, false, false, false, true, false,
        false, false, true, false, false, false, true, false],
  'Given the new functions, when their grants are checked, then only the API role runs the API''s ones'
);

select is(
  array(select has_function_privilege(r, f, 'execute')
          from unnest(array['messaging.in_quiet_hours(time, time, time)', 'jobs.is_urgent(uuid, uuid)']) f
          cross join unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r),
  array[false, false, false, false, false, false, false, false],
  'Given the new functions, when their grants are checked, then the helpers are run by no role'
);

select * from finish();
rollback;
