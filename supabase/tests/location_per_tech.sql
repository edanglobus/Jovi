-- B802 and B804 acceptance in the database: location per tech, and whether On my way emails the customer.
-- Spec: agent-os/specs/2026-12-26-2300-location-per-tech
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000802' || tag)::uuid
$$;
-- Olive owns Key Pro, where Dani is a tech. Bob is another business's.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550080200', now()), (pg_temp.id('a01'), '+15550080201', now()),
  (pg_temp.id('b00'), '+15550080210', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550080200', 'Olive'), (pg_temp.id('a01'), '+15550080201', 'Dani'),
  (pg_temp.id('b00'), '+15550080210', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/Chicago'), (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'), (pg_temp.id('ad1'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions where key <> 'job.accept'
  union all select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all select pg_temp.id('00a'), pg_temp.id('ad1'), k from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0')), (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ad1')),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'));

create function pg_temp.act_as(person text) returns void language sql as $$
  select set_config('request.jwt.claims',
                    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true)
$$;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0e1'), pg_temp.id('00a'), 'lockout', 'Lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('0f1'), pg_temp.id('00a'), '+15558020001', 'Carla', '1 Main St', 1, 'carla@example.com'),
  (pg_temp.id('0f2'), pg_temp.id('00a'), '+15558020002', 'Ella', '9 Elm St', 1, null);
create function pg_temp.make(n text, customer text) returns void language plpgsql as $$
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.id(n), pg_temp.id('00a'), pg_temp.id(customer), pg_temp.id('0e1'), '1 Main St', pg_temp.id('a00'));
  update jobs.jobs set tech_id = pg_temp.id('a01') where id = pg_temp.id(n);
  update jobs.jobs set status = 'accepted' where id = pg_temp.id(n);
end
$$;
create function pg_temp.turn(member text, is_on boolean) returns text language sql as $$
  select identity.set_member_location(pg_temp.id('00a'), pg_temp.id(member), is_on) ->> 'outcome'
$$;
create function pg_temp.point_of(n text, step text) returns text language sql as $$
  select coalesce((select lat::text from jobs.job_events where job_id = pg_temp.id(n) and to_status = step), 'none')
$$;
create function pg_temp.told(n text) returns text language sql as $$
  select jobs.work_view(pg_temp.id('00a'), pg_temp.id(n)) ->> 'will_tell_customer'
$$;
select pg_temp.make('0c1', '0f1');
select pg_temp.make('0c2', '0f2');

create function pg_temp.team_says() returns text language sql as $$
  select m ->> 'location_on' from jsonb_array_elements(identity.team_members(pg_temp.id('00a'))) m
   where m ->> 'user_id' = pg_temp.id('a01')::text
$$;

select pg_temp.act_as('a00');
select is(pg_temp.team_says(), 'false', 'Given a new member, then location is off');

select pg_temp.act_as('a01');
select is(pg_temp.told('0c1'), 'false', 'Given a business with no postal address, then no email goes out, so not');
update identity.businesses set address_street = '5 Oak St', address_city = 'Austin', address_region = 'TX',
       address_postal_code = '78701', address_country = 'US' where id = pg_temp.id('00a');
select is(pg_temp.told('0c1'), 'true', 'Given an accepted job whose customer has an email, then they will be told');
select is(pg_temp.told('0c2'), 'false', 'Given no email, then not');
select is(jobs.move_status(pg_temp.id('00a'), pg_temp.id('0c1'), 'on_the_way', 40.1, -74, 5) ->> 'outcome', 'moved',
          'Given location is off, when the tech moves a job with a point, then the job moves');
select is(pg_temp.point_of('0c1', 'on_the_way'), 'none', 'And no point is saved');
select is(pg_temp.told('0c1'), 'false', 'Given the job is on the way, then nothing more will be told');
select throws_ok($$ select pg_temp.turn('a01', true) $$, '42501', null, 'A tech can not turn it on');

select pg_temp.act_as('a00');
select is(pg_temp.turn('a01', true), 'saved', 'When the owner turns it on, then it is saved');
select is(pg_temp.team_says(), 'true', 'And the team list says on');
select is(pg_temp.turn('b00', true), 'not_found', 'Given a person of another business, then not found');

select pg_temp.act_as('a01');
select is(identity.my_businesses() -> 0 ->> 'locationOn', 'true', 'And the tech''s own list says on');
select jobs.move_status(pg_temp.id('00a'), pg_temp.id('0c1'), 'arrived', 40.2, -74, 5);
select is(pg_temp.point_of('0c1', 'arrived'), '40.2', 'When the tech moves a job with a point, then it is saved');

select pg_temp.act_as('a00');
select pg_temp.turn('a01', false);
select pg_temp.act_as('a01');
select jobs.move_status(pg_temp.id('00a'), pg_temp.id('0c2'), 'on_the_way', 40.3, -74, 5);
select is(pg_temp.point_of('0c2', 'on_the_way'), 'none', 'Given the owner turns it off again, then the next point is not saved');

select pg_temp.act_as('b00');
select throws_ok($$ select pg_temp.turn('a01', true) $$, '42501', null, 'Given the owner of another business, then refused');

select pg_temp.make('0c3', '0f1');
insert into messaging.email_suppressions (business_id, email_hash)
  values (pg_temp.id('00a'), messaging.email_hash('carla@example.com'));
select pg_temp.act_as('a01');
select is(pg_temp.told('0c3'), 'false', 'Given the customer unsubscribed, then they will not be told');

select pg_temp.act_as('a00');
select pg_temp.turn('a01', true);
update identity.memberships set active = false where user_id = pg_temp.id('a01');
update identity.memberships set active = true where user_id = pg_temp.id('a01');
select is(pg_temp.team_says(), 'false', 'Given a tech who was turned off and is back, then location is off again');
select is(
  (select count(*)::integer from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    cross join unnest(array['identity.location_on(uuid,uuid)', 'messaging.reaches_customer(uuid,uuid)']) f
   where has_function_privilege(r, f, 'execute')), 0, 'No app role runs the two doors');
select is(
  array(select r from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
         where has_function_privilege(r, 'identity.set_member_location(uuid,uuid,boolean)', 'execute')),
  array['jovi_api'], 'And only the API turns location on');
select * from finish();
rollback;
