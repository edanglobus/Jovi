-- B294 acceptance "Planning", "Day facts", "Send" and "Permissions" (database side): the hourly
-- planner adds one 'messaging.evening_summary' queue item per live business for the next 19:00
-- in its time zone; jobs.day_summary counts the day; messaging.evening_summary writes one
-- evening_summary center row per analytics.view_all holder and marks the day sent.
-- Spec: agent-os/specs/2026-12-20-1800-evening-summary
-- now() is fixed for the transaction and can't be set, so lines that need a local hour (15:00,
-- 20:00) pick a time zone where it is that hour now. jobs.day_summary takes its time, so the day
-- facts use a fixed day (2026-12-18, New York). Every statement that touches a new object goes
-- through pg_temp.answer, pg_temp.state_as or a guarded helper, so one red line does not stop
-- the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000294' || tag)::uuid
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too).
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- Runs a statement as a role: 'ok', or the SQLSTATE it fails with.
create function pg_temp.state_as(r text, statement text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', r)::text, true);
  execute format('set local role %I', r);
  execute statement;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return 'ok';
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- A fixed-offset zone where the local hour is `hour` right now (Etc/GMT-3 is UTC+3).
create function pg_temp.zone_at(hour int) returns text language sql stable as $$
  select z from (
    select h, case when h > 0 then 'Etc/GMT-' || h when h < 0 then 'Etc/GMT+' || -h
                   else 'Etc/GMT' end as z
      from generate_series(-12, 14) h) s
   where extract(hour from now() at time zone z) = hour
   order by abs(h) limit 1
$$;

-- The local date of the next 19:00 after now() in a zone, and that 19:00 as a time.
create function pg_temp.next_day(zone text) returns date language sql stable as $$
  select case when (now() at time zone zone)::time < time '19:00'
              then (now() at time zone zone)::date
              else (now() at time zone zone)::date + 1 end
$$;
create function pg_temp.next_19(zone text) returns timestamptz language sql stable as $$
  select (pg_temp.next_day(zone) + time '19:00') at time zone zone
$$;
create function pg_temp.today(zone text) returns date language sql stable as $$
  select (now() at time zone zone)::date
$$;

-- UTC offset of a zone at a time.
create function pg_temp.offset_at(zone text, t timestamptz) returns interval language sql stable as $$
  select (t at time zone zone) - (t at time zone 'UTC')
$$;

-- A zone whose clocks change between now and its next 19:00 (the night the clocks change), when
-- one does today; else New York.
create function pg_temp.dst_zone() returns text language sql stable as $$
  select coalesce(
    (select z from unnest(array['America/New_York', 'America/Chicago', 'America/Denver',
                                'America/Los_Angeles', 'America/Santiago', 'Australia/Sydney',
                                'Europe/Berlin', 'Europe/London', 'Pacific/Auckland']) z
      where pg_temp.offset_at(z, now()) <> pg_temp.offset_at(z, pg_temp.next_19(z))
      order by z limit 1),
    'America/New_York')
$$;

-- Fixtures, as the database owner.
-- Planner businesses: b01 Day Keys (New York, or a zone at 15:00 when New York is past 19:00),
-- b02 Night Keys (20:00 local), b03 Done Keys (15:00, today's item done), b04 West Keys (moves to
-- Los Angeles, item never claimed), b05 Tried Keys (item claimed once), b06 Due Keys (item due),
-- b07 Clock Keys (DST zone), b08 Gone Keys (deleted).
-- Send businesses (New York): b11 Lock Pros (Olive owns, Dani is a tech, one done job today),
-- b13 Off Keys (Cara turned evening_summary off), b14 Quiet Keys (Quinn in quiet hours), b15 Late
-- Keys (Tia), b16 Lost Keys (deleted, Gus owns), b17 Two Keys (Ivy owns, Ned owns but disabled),
-- b18 Bob Locks (Bob owns, one done job today, never summed).
-- Day facts businesses (New York, day 2026-12-18): b21 to b27.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(t), '+1555029400' || right(t, 2), now()
    from unnest(array['a00', 'a01', 'a03', 'a04', 'a05', 'a06', 'a07', 'a08', 'a09', 'a10']) t;
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+155502940000', 'Olive'),
  (pg_temp.id('a01'), '+155502940001', 'Dani'),
  (pg_temp.id('a03'), '+155502940003', 'Cara'),
  (pg_temp.id('a04'), '+155502940004', 'Quinn'),
  (pg_temp.id('a05'), '+155502940005', 'Tia'),
  (pg_temp.id('a06'), '+155502940006', 'Gus'),
  (pg_temp.id('a07'), '+155502940007', 'Ivy'),
  (pg_temp.id('a08'), '+155502940008', 'Ned'),
  (pg_temp.id('a09'), '+155502940009', 'Desk'),
  (pg_temp.id('a10'), '+155502940010', 'Bob');

insert into identity.businesses (id, name, time_zone, deleted_at) values
  (pg_temp.id('b01'), 'Day Keys',
   case when extract(hour from now() at time zone 'America/New_York') < 18
        then 'America/New_York' else pg_temp.zone_at(15) end, null),
  (pg_temp.id('b02'), 'Night Keys', pg_temp.zone_at(20), null),
  (pg_temp.id('b03'), 'Done Keys', pg_temp.zone_at(15), null),
  (pg_temp.id('b04'), 'West Keys', 'America/New_York', null),
  (pg_temp.id('b05'), 'Tried Keys', pg_temp.zone_at(15), null),
  (pg_temp.id('b06'), 'Due Keys', pg_temp.zone_at(15), null),
  (pg_temp.id('b07'), 'Clock Keys', pg_temp.dst_zone(), null),
  (pg_temp.id('b08'), 'Gone Keys', pg_temp.zone_at(15), now() - interval '1 day'),
  (pg_temp.id('b11'), 'Lock Pros', 'America/New_York', null),
  (pg_temp.id('b13'), 'Off Keys', 'America/New_York', null),
  (pg_temp.id('b14'), 'Quiet Keys', 'America/New_York', null),
  (pg_temp.id('b15'), 'Late Keys', 'America/New_York', null),
  (pg_temp.id('b16'), 'Lost Keys', 'America/New_York', now() - interval '1 day'),
  (pg_temp.id('b17'), 'Two Keys', 'America/New_York', null),
  (pg_temp.id('b18'), 'Bob Locks', 'America/New_York', null),
  (pg_temp.id('b21'), 'Facts One', 'America/New_York', null),
  (pg_temp.id('b22'), 'Facts Two', 'America/New_York', null),
  (pg_temp.id('b23'), 'Facts Three', 'America/New_York', null),
  (pg_temp.id('b24'), 'Facts Four', 'America/New_York', null),
  (pg_temp.id('b25'), 'Facts Five', 'America/New_York', null),
  (pg_temp.id('b26'), 'Facts Six', 'America/New_York', null),
  (pg_temp.id('b27'), 'Facts Seven', 'America/New_York', null);

-- An owner role (every action, analytics.view_all too) in each send business; a tech role in
-- Lock Pros.
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id('d' || bb), pg_temp.id('b' || bb), 'owner', 'Owner'
    from unnest(array['11', '13', '14', '15', '16', '17', '18']) bb
  union all
  select pg_temp.id('e11'), pg_temp.id('b11'), 'technician', 'Technician';
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('b' || bb), pg_temp.id('d' || bb), p.key
    from unnest(array['11', '13', '14', '15', '16', '17', '18']) bb cross join identity.permissions p
  union all
  select pg_temp.id('b11'), pg_temp.id('e11'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('b11'), pg_temp.id('a00'), pg_temp.id('d11'), null, true),
  (pg_temp.id('b11'), pg_temp.id('a01'), pg_temp.id('e11'), 40, true),
  (pg_temp.id('b13'), pg_temp.id('a03'), pg_temp.id('d13'), null, true),
  (pg_temp.id('b14'), pg_temp.id('a04'), pg_temp.id('d14'), null, true),
  (pg_temp.id('b15'), pg_temp.id('a05'), pg_temp.id('d15'), null, true),
  (pg_temp.id('b16'), pg_temp.id('a06'), pg_temp.id('d16'), null, true),
  (pg_temp.id('b17'), pg_temp.id('a07'), pg_temp.id('d17'), null, true),
  (pg_temp.id('b17'), pg_temp.id('a08'), pg_temp.id('d17'), null, false),
  (pg_temp.id('b18'), pg_temp.id('a10'), pg_temp.id('d18'), null, true);

-- Cara turned evening_summary off; Quinn is inside quiet hours right now (it is "19:00" when
-- the item runs).
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.id('b13'), pg_temp.id('a03'), 'evening_summary', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.id('b14'), pg_temp.id('a04'),
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);

-- One job type and customer for each business with jobs.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id('7' || bb), pg_temp.id('b' || bb), 'rekey', 'Rekey', 'key', 60
    from unnest(array['11', '18', '21', '22', '23', '24', '25', '26']) bb;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id('8' || bb), pg_temp.id('b' || bb), '+15552940' || bb || '00', 'Carla',
         '1 Main St', 1
    from unnest(array['11', '18', '21', '22', '23', '24', '25', '26']) bb;

-- A job in a given state. Written with no trigger after the insert, as a closed or moved job
-- looks (money columns all set when there is an amount).
create function pg_temp.job(tag text, bb text, status text,
                            closed_at timestamptz default null, method text default null,
                            cents bigint default null, changed_at timestamptz default null,
                            scheduled_at timestamptz default null, deleted boolean default false)
returns void language plpgsql as $$
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.id(tag), pg_temp.id('b' || bb), pg_temp.id('8' || bb), pg_temp.id('7' || bb),
          '1 Main St', pg_temp.id('a09'));
  set local session_replication_role = replica;
  update jobs.jobs j
     set status = job.status, closed_at = job.closed_at, amount_cents = job.cents,
         payment_method = job.method, paid_to = case when job.cents is not null then 'tech' end,
         tech_percent = case when job.cents is not null then 40 end,
         tech_share_cents = job.cents * 4 / 10, business_share_cents = job.cents - job.cents * 4 / 10,
         status_changed_at = coalesce(job.changed_at, j.status_changed_at),
         scheduled_at = job.scheduled_at,
         deleted_at = case when job.deleted then now() end
   where j.id = pg_temp.id(tag);
  set local session_replication_role = origin;
end
$$;

-- The fixed day of the facts lines: 2026-12-18 in New York.
create function pg_temp.ny(t text) returns timestamptz language sql immutable as $$
  select (t::timestamp) at time zone 'America/New_York'
$$;

-- Send: Lock Pros and Bob Locks each closed one job done today (at local midnight, before now).
select pg_temp.job('901', '11', 'done',
                   (pg_temp.today('America/New_York') + time '00:00') at time zone 'America/New_York',
                   'cash', 9550);
select pg_temp.job('902', '18', 'done',
                   (pg_temp.today('America/New_York') + time '00:00') at time zone 'America/New_York',
                   'cash', 7000);

-- Day facts, at 2026-12-18 19:00 New York.
-- b21: done today cash $120 and card $80.50, done yesterday cash $50, canceled today.
select pg_temp.job('911', '21', 'done', pg_temp.ny('2026-12-18 10:00'), 'cash', 12000);
select pg_temp.job('912', '21', 'done', pg_temp.ny('2026-12-18 14:00'), 'card', 8050);
select pg_temp.job('913', '21', 'done', pg_temp.ny('2026-12-17 15:00'), 'cash', 5000);
select pg_temp.job('914', '21', 'canceled', pg_temp.ny('2026-12-18 12:00'));
-- b22: done by check $30 and by cash $20.
select pg_temp.job('921', '22', 'done', pg_temp.ny('2026-12-18 09:00'), 'check', 3000);
select pg_temp.job('922', '22', 'done', pg_temp.ny('2026-12-18 11:00'), 'cash', 2000);
-- b23: done at 23:30 New York the day before (04:30 UTC on the 18th).
select pg_temp.job('931', '23', 'done', pg_temp.ny('2026-12-17 23:30'), 'cash', 7000);
-- b24: new, taken, on the way (5 minutes), and new scheduled for tomorrow.
select pg_temp.job('941', '24', 'new');
select pg_temp.job('942', '24', 'accepted');
select pg_temp.job('943', '24', 'on_the_way', changed_at => pg_temp.ny('2026-12-18 18:55'));
select pg_temp.job('944', '24', 'new', scheduled_at => pg_temp.ny('2026-12-19 10:00'));
-- b25: on the way for 61 minutes and for 59 minutes.
select pg_temp.job('951', '25', 'on_the_way', changed_at => pg_temp.ny('2026-12-18 17:59'));
select pg_temp.job('952', '25', 'on_the_way', changed_at => pg_temp.ny('2026-12-18 18:01'));
-- b26: deleted jobs only: done today, new, on the way 61 minutes.
select pg_temp.job('961', '26', 'done', pg_temp.ny('2026-12-18 10:00'), 'cash', 4000, deleted => true);
select pg_temp.job('962', '26', 'new', deleted => true);
select pg_temp.job('963', '26', 'on_the_way', changed_at => pg_temp.ny('2026-12-18 17:59'),
                   deleted => true);

-- Queue items already there before the planner runs.
-- b03: today's item already ran. b04: waiting, never claimed, at the old New York time (or soon
-- when that passed). b05: claimed once, waiting an hour out. b06: never claimed, already due.
update identity.businesses set time_zone = 'America/Los_Angeles' where id = pg_temp.id('b04');
insert into platform.queue (id, business_id, kind, payload, run_at, state, tries, done_at) values
  (pg_temp.id('f03'), pg_temp.id('b03'), 'messaging.evening_summary',
   jsonb_build_object('day', pg_temp.today(pg_temp.zone_at(15))), now() - interval '1 hour',
   'done', 1, now() - interval '1 hour'),
  (pg_temp.id('f04'), pg_temp.id('b04'), 'messaging.evening_summary',
   jsonb_build_object('day', pg_temp.next_day('America/Los_Angeles')),
   greatest((pg_temp.next_day('America/Los_Angeles') + time '19:00') at time zone 'America/New_York',
            now() + interval '1 minute'),
   'waiting', 0, null),
  (pg_temp.id('f05'), pg_temp.id('b05'), 'messaging.evening_summary',
   jsonb_build_object('day', pg_temp.next_day(pg_temp.zone_at(15))), now() + interval '1 hour',
   'waiting', 1, null),
  (pg_temp.id('f06'), pg_temp.id('b06'), 'messaging.evening_summary',
   jsonb_build_object('day', pg_temp.next_day(pg_temp.zone_at(15))), now() - interval '1 minute',
   'waiting', 0, null);

grant usage on schema extensions to jovi_api, authenticated, anon, service_role;

-- Runs the planner as the owner (pg_cron does); null while the function is missing.
create function pg_temp.plan() returns int language plpgsql as $$
declare
  result int;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select messaging.plan_evening_summaries()' into result;
  return result;
exception when undefined_function then
  return null;
end
$$;

-- The business's evening summary queue items, as the database owner.
create function pg_temp.items(bb text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'state', q.state, 'payload', q.payload, 'run_at', q.run_at,
           'tries', q.tries, 'requested_by', q.requested_by) order by q.created_at, q.id), '[]')
    from platform.queue q
   where q.business_id = pg_temp.id('b' || bb) and q.kind = 'messaging.evening_summary'
$$;

-- jobs.day_summary as the database owner (granted to no one), or the SQLSTATE.
create function pg_temp.facts(bb text, at timestamptz) returns jsonb language sql as $$
  select pg_temp.answer(format('select jobs.day_summary(%L, %L)', pg_temp.id('b' || bb), at))
$$;

-- messaging.evening_summary as the API with no caller (the queue worker).
create function pg_temp.send(bb text, day date) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role jovi_api';
  result := pg_temp.answer(format('select messaging.evening_summary(%L, %L)',
                                  pg_temp.id('b' || bb), day));
  reset role;
  return result;
end
$$;

-- A person's evening_summary center rows in a business, as "category:job" ('-' for no job).
create function pg_temp.rows_of(bb text, person text) returns text[] language sql as $$
  select coalesce(array_agg(n.category || ':' || coalesce(n.job_id::text, '-') order by n.id), '{}')
    from messaging.notifications n
   where n.business_id = pg_temp.id('b' || bb) and n.user_id = pg_temp.id(person)
     and n.category = 'evening_summary'
$$;

-- How many days are marked sent for a business and day; null while the table is missing.
create function pg_temp.marked(bb text, day date) returns int language plpgsql as $$
declare
  result int;
begin
  execute 'select count(*)::int from messaging.evening_summaries where business_id = $1 and day = $2'
    into result using pg_temp.id('b' || bb), day;
  return result;
exception when undefined_table then
  return null;
end
$$;

-- An answer's notifications, cut to who, what and whether it pushes.
create function pg_temp.sent(answer jsonb) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', n -> 'user_id', 'category', n -> 'category',
                                               'job_id', n -> 'job_id', 'push', n -> 'push')
                            order by n ->> 'user_id'), '[]')
    from jsonb_array_elements(case when jsonb_typeof(answer -> 'notifications') = 'array'
                                   then answer -> 'notifications' else '[]' end) n
$$;

-- Planning ---------------------------------------------------------------------------------------

create temp table runs (name text primary key, answer int);
insert into runs select 'first', pg_temp.plan();

select is(
  (select jsonb_agg(i - 'id' - 'tries') from jsonb_array_elements(pg_temp.items('01')) i),
  jsonb_build_array(jsonb_build_object(
    'state', 'waiting',
    'payload', jsonb_build_object('day', pg_temp.today(b.time_zone)),
    'run_at', (pg_temp.today(b.time_zone) + time '19:00') at time zone b.time_zone,
    'requested_by', null)),
  'Given a live business in America/New_York at 15:00 local, when messaging.plan_evening_summaries runs, then one waiting ''messaging.evening_summary'' queue row of that business is written with payload {day: today local}, run_at today 19:00 New York time and no requester'
) from identity.businesses b where b.id = pg_temp.id('b01');

select is(
  (select jsonb_agg(jsonb_build_object('payload', i -> 'payload', 'run_at', i -> 'run_at'))
     from jsonb_array_elements(pg_temp.items('02')) i),
  jsonb_build_array(jsonb_build_object(
    'payload', jsonb_build_object('day', pg_temp.today(b.time_zone) + 1),
    'run_at', (pg_temp.today(b.time_zone) + 1 + time '19:00') at time zone b.time_zone)),
  'Given a live business at 20:00 local, when messaging.plan_evening_summaries runs, then its one new item is for tomorrow at 19:00 local'
) from identity.businesses b where b.id = pg_temp.id('b02');

insert into runs select 'second', pg_temp.plan();

select is(
  jsonb_build_object(
    'first_added', (select answer from runs where name = 'first') > 0,
    'second_added', (select answer from runs where name = 'second'),
    'day_keys', jsonb_array_length(pg_temp.items('01')),
    'night_keys', jsonb_array_length(pg_temp.items('02'))),
  '{"first_added": true, "second_added": 0, "day_keys": 1, "night_keys": 1}'::jsonb,
  'Given the planner already ran, when it runs again, then no second item is written for the same business and day'
);

select is(
  jsonb_build_object(
    'planner_ran', (select answer from runs where name = 'first') is not null,
    'items', (select jsonb_agg(jsonb_build_object('id', i -> 'id', 'state', i -> 'state'))
                from jsonb_array_elements(pg_temp.items('03')) i)),
  jsonb_build_object(
    'planner_ran', true,
    'items', jsonb_build_array(jsonb_build_object('id', pg_temp.id('f03'), 'state', 'done'))),
  'Given today''s item already ran (done), when the planner runs before 19:00 the same day, then no new item for that day is written'
);

select is(
  (select jsonb_agg(jsonb_build_object('id', i -> 'id', 'state', i -> 'state', 'run_at', i -> 'run_at'))
     from jsonb_array_elements(pg_temp.items('04')) i),
  jsonb_build_array(jsonb_build_object(
    'id', pg_temp.id('f04'), 'state', 'waiting',
    'run_at', pg_temp.next_19('America/Los_Angeles'))),
  'Given a waiting item never claimed, when the business time zone changes to America/Los_Angeles and the planner runs, then the same item moves to 19:00 Los Angeles time'
);

-- f05 was written an hour out and f06 a minute ago: unchanged means still there, and no
-- second item for their day.
select is(
  jsonb_build_object(
    'planner_ran', (select answer from runs where name = 'first') is not null,
    'claimed', (select jsonb_agg(jsonb_build_object(
                         'id', i -> 'id', 'after_now', (i ->> 'run_at')::timestamptz - now()))
                  from jsonb_array_elements(pg_temp.items('05')) i),
    'due', (select jsonb_agg(jsonb_build_object(
                     'id', i -> 'id', 'after_now', (i ->> 'run_at')::timestamptz - now()))
              from jsonb_array_elements(pg_temp.items('06')) i)),
  jsonb_build_object(
    'planner_ran', true,
    'claimed', jsonb_build_array(jsonb_build_object('id', pg_temp.id('f05'), 'after_now', interval '1 hour')),
    'due', jsonb_build_array(jsonb_build_object('id', pg_temp.id('f06'), 'after_now', interval '-1 minute'))),
  'Given a waiting item already claimed once (tries 1) or already due, when the planner runs, then its run_at is not changed'
);

select is(
  (select jsonb_agg(jsonb_build_object(
            'day', i -> 'payload' -> 'day',
            'local', ((i ->> 'run_at')::timestamptz at time zone b.time_zone)))
     from jsonb_array_elements(pg_temp.items('07')) i),
  jsonb_build_array(jsonb_build_object(
    'day', pg_temp.next_day(b.time_zone),
    'local', pg_temp.next_day(b.time_zone) + time '19:00')),
  'Given the night the clocks change, when the planner plans that day, then run_at is 19:00 local time of that day'
) from identity.businesses b where b.id = pg_temp.id('b07');

select is(
  jsonb_build_object('planner_ran', (select answer from runs where name = 'first') is not null,
                     'items', pg_temp.items('08')),
  '{"planner_ran": true, "items": []}'::jsonb,
  'Given a deleted business, when the planner runs, then it gets no item'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'plan-evening-summaries'$$,
  $$values ('plan-evening-summaries', '47 * * * *', 'select messaging.plan_evening_summaries()')$$,
  'Given the migrations ran, when cron.job is read, then one ''plan-evening-summaries'' job runs messaging.plan_evening_summaries() at minute 47 of each hour'
);

-- Day facts --------------------------------------------------------------------------------------

select is(
  (select jsonb_build_object('jobs_done', f -> 'jobs_done', 'money_in', f -> 'money_in')
     from pg_temp.facts('21', pg_temp.ny('2026-12-18 19:00')) f),
  '{"jobs_done": 2, "money_in": [{"method": "cash", "cents": 12000}, {"method": "card", "cents": 8050}]}'::jsonb,
  'Given today 2 done jobs (cash $120, card $80.50), 1 done job closed yesterday and 1 canceled today, when jobs.day_summary runs at 19:00, then jobs_done is 2 and money_in is [{cash, 12000}, {card, 8050}]'
);

select is(
  (select f -> 'money_in' from pg_temp.facts('22', pg_temp.ny('2026-12-18 19:00')) f),
  '[{"method": "cash", "cents": 2000}, {"method": "check", "cents": 3000}]'::jsonb,
  'Given done jobs paid by check and by cash, when jobs.day_summary runs, then money_in lists cash before check, and a method with no job is not listed'
);

select is(
  (select jsonb_build_object('jobs_done', f -> 'jobs_done', 'money_in', f -> 'money_in')
     from pg_temp.facts('23', pg_temp.ny('2026-12-18 19:00')) f),
  '{"jobs_done": 0, "money_in": []}'::jsonb,
  'Given a job closed done at 23:30 local yesterday (after midnight UTC today), when jobs.day_summary runs today, then it is not counted'
);

select is(
  (select jsonb_build_object('open', f -> 'open', 'stuck', f -> 'stuck')
     from pg_temp.facts('24', pg_temp.ny('2026-12-18 19:00')) f),
  '{"open": 3, "stuck": 0}'::jsonb,
  'Given open jobs new, taken, on the way and one scheduled for tomorrow, when jobs.day_summary runs, then open is 3 (the job scheduled later is not counted)'
);

select is(
  (select jsonb_build_object('open', f -> 'open', 'stuck', f -> 'stuck')
     from pg_temp.facts('25', pg_temp.ny('2026-12-18 19:00')) f),
  '{"open": 2, "stuck": 1}'::jsonb,
  'Given a job on the way for 61 minutes and one for 59 minutes, when jobs.day_summary runs, then stuck is 1 and both count as open'
);

select is(
  (select f - 'day' from pg_temp.facts('26', pg_temp.ny('2026-12-18 19:00')) f),
  '{"jobs_done": 0, "money_in": [], "open": 0, "stuck": 0}'::jsonb,
  'Given a deleted job, when jobs.day_summary runs, then it is in no count'
);

select is(
  pg_temp.facts('27', pg_temp.ny('2026-12-18 19:00')),
  '{"day": "2026-12-18", "jobs_done": 0, "money_in": [], "open": 0, "stuck": 0}'::jsonb,
  'Given no jobs today, when jobs.day_summary runs, then jobs_done 0, money_in [], open 0 and stuck 0'
);

-- Send -------------------------------------------------------------------------------------------

create temp table sends (name text primary key, answer jsonb);
insert into sends values ('lock_pros', pg_temp.send('11', pg_temp.today('America/New_York')));

select is(
  (select jsonb_build_object(
            'owner_rows', pg_temp.rows_of('11', 'a00'), 'tech_rows', pg_temp.rows_of('11', 'a01'),
            'outcome', s.answer -> 'outcome', 'businessName', s.answer -> 'businessName',
            'summary', s.answer -> 'summary', 'notifications', pg_temp.sent(s.answer))
     from sends s where s.name = 'lock_pros'),
  jsonb_build_object(
    'owner_rows', array['evening_summary:-'], 'tech_rows', array[]::text[],
    'outcome', 'ok', 'businessName', 'Lock Pros',
    'summary', jsonb_build_object('day', pg_temp.today('America/New_York'), 'jobs_done', 1,
                                  'money_in', '[{"method": "cash", "cents": 9550}]'::jsonb,
                                  'open', 0, 'stuck', 0),
    'notifications', jsonb_build_array(jsonb_build_object(
      'user_id', pg_temp.id('a00'), 'category', 'evening_summary', 'job_id', null, 'push', true))),
  'Given an owner (analytics.view_all) and a tech, when messaging.evening_summary runs for today, then the owner gets one evening_summary center row with no job, the tech gets none, and the answer has outcome ok, the business name, the day facts and one notification with push true'
);

insert into sends values ('lock_pros_again', pg_temp.send('11', pg_temp.today('America/New_York')));

select is(
  jsonb_build_object(
    'first', (select answer -> 'outcome' from sends where name = 'lock_pros'),
    'again', (select answer from sends where name = 'lock_pros_again'),
    'owner_rows', pg_temp.rows_of('11', 'a00'),
    'marked', pg_temp.marked('11', pg_temp.today('America/New_York'))),
  '{"first": "ok", "again": {"outcome": "skipped", "reason": "already_sent"}, "owner_rows": ["evening_summary:-"], "marked": 1}'::jsonb,
  'Given messaging.evening_summary already ran for the business and day, when it runs again, then it answers skipped already_sent and writes nothing'
);

insert into sends values ('off', pg_temp.send('13', pg_temp.today('America/New_York')));

select is(
  jsonb_build_object(
    'outcome', (select answer -> 'outcome' from sends where name = 'off'),
    'rows', pg_temp.rows_of('13', 'a03'),
    'marked', pg_temp.marked('13', pg_temp.today('America/New_York'))),
  '{"outcome": "ok", "rows": [], "marked": 1}'::jsonb,
  'Given an owner who turned evening_summary off, when messaging.evening_summary runs, then that owner gets no row and the day is still marked sent'
);

insert into sends values ('quiet', pg_temp.send('14', pg_temp.today('America/New_York')));

select is(
  jsonb_build_object(
    'rows', pg_temp.rows_of('14', 'a04'),
    'notifications', (select pg_temp.sent(answer) from sends where name = 'quiet')),
  jsonb_build_object(
    'rows', array['evening_summary:-'],
    'notifications', jsonb_build_array(jsonb_build_object(
      'user_id', pg_temp.id('a04'), 'category', 'evening_summary', 'job_id', null, 'push', false))),
  'Given an owner in quiet hours at 19:00, when messaging.evening_summary runs, then the center row is saved and its notification has push false'
);

insert into sends values ('late', pg_temp.send('15', pg_temp.today('America/New_York') - 1));

select is(
  jsonb_build_object(
    'answer', (select answer from sends where name = 'late'),
    'rows', pg_temp.rows_of('15', 'a05'),
    'marked', pg_temp.marked('15', pg_temp.today('America/New_York') - 1)),
  '{"answer": {"outcome": "skipped", "reason": "too_late"}, "rows": [], "marked": 0}'::jsonb,
  'Given the local day already ended, when messaging.evening_summary runs for it, then it answers skipped too_late and writes nothing'
);

insert into sends values ('early', pg_temp.send('15', pg_temp.today('America/New_York') + 1));

select is(
  jsonb_build_object(
    'answer', (select answer from sends where name = 'early'),
    'rows', pg_temp.rows_of('15', 'a05'),
    'marked', pg_temp.marked('15', pg_temp.today('America/New_York') + 1)),
  '{"answer": {"outcome": "skipped", "reason": "not_due"}, "rows": [], "marked": 0}'::jsonb,
  'Given a local day not yet begun, when messaging.evening_summary runs for it, then it answers skipped not_due, writes nothing and does not mark that day sent'
);

insert into sends values ('gone', pg_temp.send('16', pg_temp.today('America/New_York')));

select is(
  jsonb_build_object(
    'answer', (select answer from sends where name = 'gone'),
    'rows', pg_temp.rows_of('16', 'a06')),
  '{"answer": {"outcome": "skipped", "reason": "not_found"}, "rows": []}'::jsonb,
  'Given a deleted business, when messaging.evening_summary runs, then it answers skipped not_found'
);

insert into sends values ('two', pg_temp.send('17', pg_temp.today('America/New_York')));

select is(
  jsonb_build_object(
    'outcome', (select answer -> 'outcome' from sends where name = 'two'),
    'active', pg_temp.rows_of('17', 'a07'), 'disabled', pg_temp.rows_of('17', 'a08')),
  '{"outcome": "ok", "active": ["evening_summary:-"], "disabled": []}'::jsonb,
  'Given a disabled owner, when messaging.evening_summary runs, then that owner gets no row'
);

-- Permissions ------------------------------------------------------------------------------------

-- Lock Pros (A) and Bob Locks (B) each closed one job today; only A's summary ran.
select is(
  jsonb_build_object(
    'holders', (select coalesce(jsonb_agg(n.user_id order by n.user_id), '[]')
                  from messaging.notifications n
                 where n.business_id = pg_temp.id('b11') and n.category = 'evening_summary'),
    'jobs_done', (select answer -> 'summary' -> 'jobs_done' from sends where name = 'lock_pros'),
    'money_in', (select answer -> 'summary' -> 'money_in' from sends where name = 'lock_pros')),
  jsonb_build_object(
    'holders', jsonb_build_array(pg_temp.id('a00')),
    'jobs_done', 1,
    'money_in', '[{"method": "cash", "cents": 9550}]'::jsonb),
  'Given a business A item, when messaging.evening_summary runs, then only owners of business A get a row and the facts count only business A''s jobs'
);

select is(
  jsonb_build_object(
    'a_ran', (select answer -> 'outcome' from sends where name = 'lock_pros'),
    'bob_rows', (select count(*) from messaging.notifications n
                  where n.user_id = pg_temp.id('a10') and n.category = 'evening_summary')),
  '{"a_ran": "ok", "bob_rows": 0}'::jsonb,
  'Given an owner of business B only, when business A''s summary runs, then they get nothing'
);

-- Guard (holds before B294 too): the kind must never get a queue_kinds row.
select is(
  array(select pg_temp.state_as(r, format(
          'select platform.enqueue(%L, ''messaging.evening_summary'', %L)',
          pg_temp.id('b11'), jsonb_build_object('day', '2026-12-20')))
          from unnest(array['authenticated', 'anon', 'jovi_api']) r),
  array['42501', '42501', '42501'],
  'Given roles authenticated, anon and jovi_api, when they call platform.enqueue with kind ''messaging.evening_summary'', then it is refused with 42501 (no queue_kinds row)'
);

select is(
  jsonb_build_array(pg_temp.runners('messaging.plan_evening_summaries()'),
                    pg_temp.runners('jobs.day_summary(uuid,timestamp with time zone)')),
  '[[], []]'::jsonb,
  'Given roles authenticated, anon, service_role and jovi_api, when they call messaging.plan_evening_summaries or jobs.day_summary, then they are refused'
);

select is(
  pg_temp.runners('messaging.evening_summary(uuid,date)'),
  array['jovi_api'],
  'Given roles authenticated, anon and service_role, when they call messaging.evening_summary, then they are refused; only jovi_api may call it'
);

select is(
  array(select pg_temp.state_as(r, 'select count(*) from messaging.evening_summaries')
          from unnest(array['authenticated', 'anon', 'service_role', 'jovi_api']) r),
  array['42501', '42501', '42501', '42501'],
  'Given roles authenticated, anon, service_role and jovi_api, when they read messaging.evening_summaries, then they are refused'
);

select * from finish();
rollback;
