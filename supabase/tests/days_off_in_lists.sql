-- B624 acceptance in the database: who is off is not free, gets no offer, and can still be assigned.
-- Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000625' || tag)::uuid
$$;
-- Olive owns Key Pro (Chicago). Dani and Mike are its techs; Dani is off Jan 6 and 7, 2031.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550062500', now()), (pg_temp.id('a01'), '+15550062501', now()),
  (pg_temp.id('a02'), '+15550062502', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550062500', 'Olive'), (pg_temp.id('a01'), '+15550062501', 'Dani'),
  (pg_temp.id('a02'), '+15550062502', 'Mike');
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('00a'), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'), (pg_temp.id('ad1'), pg_temp.id('00a'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions where key <> 'job.accept'
  union all select pg_temp.id('00a'), pg_temp.id('ad1'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0')), (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ad1')),
  (pg_temp.id('00a'), pg_temp.id('a02'), pg_temp.id('ad1'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.id('00a'), 'lockout', 'Lockout', 'key', 60);
insert into customers.customers (id, business_id, phone, name) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551625001', 'Grace');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, scheduled_at)
  select pg_temp.id('c0' || n), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e00'), '1 Oak Ave', pg_temp.id('a00'),
         1000 + n, 60, at
    -- 11 PM on the 7th in Chicago is the 8th in UTC.
    from (values (1, '2031-01-08 05:00Z'::timestamptz), (2, '2031-01-08 15:00Z'), (3, '2031-01-07 15:00Z')) j (n, at);

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
select identity.add_time_off(pg_temp.id('00a'), pg_temp.id('f01'), pg_temp.id('a01'), '2031-01-06', '2031-01-07');

create function pg_temp.free_at(at timestamptz) returns text language sql as $$
  select concat_ws(' ', t ->> 'is_free', t ->> 'off_until')
    from jsonb_array_elements(dispatch.techs_free_at(pg_temp.id('00a'), at, 60)) t
   where t ->> 'tech_id' = pg_temp.id('a01')::text
$$;
select is(pg_temp.free_at('2031-01-08 05:00Z'), 'false 2031-01-07', 'Given the evening of the last day off, then Dani is not free, and until when');
select is(pg_temp.free_at('2031-01-08 15:00Z'), 'true', 'The next morning Dani is free');

create function pg_temp.names(job text) returns text language sql as $$
  select string_agg(concat_ws(' ', t ->> 'name', t ->> 'off_until'), ', ' order by o)
    from jsonb_array_elements(jobs.free_techs(pg_temp.id('00a'), pg_temp.id(job)) -> 'techs') with ordinality x(t, o)
$$;
select is(pg_temp.names('c01'), 'Mike, Dani 2031-01-07', 'The list for a job of that day has Dani last, with the day');
select is(pg_temp.names('c02'), 'Dani, Mike', 'And for the next day as always');

create function pg_temp.asked(answer jsonb) returns text language sql as $$
  select coalesce((select string_agg(u.name, ',' order by u.name) from jsonb_array_elements_text(answer -> 'asked_tech_ids') a
                     join identity.users u on u.id = a::uuid), answer ->> 'outcome')
$$;
select is(pg_temp.asked(dispatch.send_offers(pg_temp.id('00a'), pg_temp.id('c01'), null, null)), 'Mike', 'An offer to everyone skips Dani');
select is(dispatch.send_offers(pg_temp.id('00a'), pg_temp.id('c01'), array[pg_temp.id('a01'), pg_temp.id('a02')], 'taking_offers') -> 'skipped' -> 0 ->> 'reason',
          'unavailable', 'A list that names Dani is told');
select is(pg_temp.asked(dispatch.send_offers(pg_temp.id('00a'), pg_temp.id('c02'), null, 'free')), 'Dani,Mike', 'The next day Dani is asked');
select is(dispatch.assign_job(pg_temp.id('00a'), pg_temp.id('c03'), pg_temp.id('a01'), false) ->> 'outcome', 'assigned',
          'The owner can still give Dani a job on a day off');

create function pg_temp.today(at timestamptz) returns text language sql as $$
  select concat_ws(' ', t ->> 'available', t ->> 'off_until')
    from jsonb_array_elements(jobs.today_at(pg_temp.id('00a'), at) -> 'techs') t where t ->> 'id' = pg_temp.id('a01')::text
$$;
select is(array[pg_temp.today('2031-01-06 18:00Z'), pg_temp.today('2031-01-09 18:00Z')], array['false 2031-01-07', 'true'],
          'Today says that Dani is off, and until when');
-- A job from yesterday that no one took is done now at the earliest. Mike is off today, not yesterday.
create function pg_temp.chicago_day() returns date language sql as $$ select (now() at time zone 'America/Chicago')::date $$;
select identity.add_time_off(pg_temp.id('00a'), pg_temp.id('f02'), pg_temp.id('a02'), pg_temp.chicago_day(), pg_temp.chicago_day());
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, created_at) values
  (pg_temp.id('c04'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e00'), '1 Oak Ave', pg_temp.id('a00'), 1004, 60, now() - interval '1 day');
select is(pg_temp.names('c04'), 'Dani, Mike ' || pg_temp.chicago_day(), 'Given a job still open from yesterday, then who is off today is off for it');
select is(pg_temp.asked(dispatch.send_offers(pg_temp.id('00a'), pg_temp.id('c04'), null, null)), 'Dani', 'And gets no offer for it');
select * from finish();
rollback;
