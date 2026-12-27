-- B626 acceptance in the database: where a business works, for the order of address suggestions.
-- Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000626' || tag)::uuid
$$;

insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550062600', now()), (pg_temp.id('b00'), '+15550062601', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550062600', 'Ann'), (pg_temp.id('b00'), '+15550062601', 'Bob');
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('00a'), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'));

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true)
$$;
select pg_temp.act_as('a00');

select is(jobs.usual_area(pg_temp.id('00a')), '{"lat": null, "lng": null, "text": null}'::jsonb,
          'Given a new business, then nothing is known');

set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes)
  select pg_temp.id('c0' || n), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e00'), n || ' Oak Ave, Austin',
         pg_temp.id('a00'), 1000 + n, 60 from generate_series(1, 3) n;
update jobs.jobs set created_at = now() + number * interval '1 second' where business_id = pg_temp.id('00a');
select is(jobs.usual_area(pg_temp.id('00a')) ->> 'text', '3 Oak Ave, Austin',
          'Given only typed addresses, then the newest one is the text to look up');

-- Copies of another business's jobs (B661).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, is_copy, created_at)
  select pg_temp.id('c0' || n), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e00'), n || ' Far St, Boston',
         pg_temp.id('a00'), 1000 + n, 60, true, now() + interval '1 day' from generate_series(4, 8) n;
select is(jobs.usual_area(pg_temp.id('00a')) ->> 'text', '3 Oak Ave, Austin',
          'Given newer jobs another business sent, then their address is not the text to look up');

update jobs.jobs set address = 'erased' where id = pg_temp.id('c03');
select is(jobs.usual_area(pg_temp.id('00a')) ->> 'text', '2 Oak Ave, Austin',
          'Given the newest job is of an erased customer, then the one before it');

update identity.businesses set address_street = '100 Congress Ave', address_city = 'Austin',
       address_region = 'TX', address_postal_code = '78701', address_country = 'US'
 where id = pg_temp.id('00a');
select is(jobs.usual_area(pg_temp.id('00a')) ->> 'text', '100 Congress Ave, Austin, TX, 78701',
          'Given its own address, then that comes first');

insert into jobs.job_places (job_id, business_id, lat, lng) values
  (pg_temp.id('c01'), pg_temp.id('00a'), 30.2, -97.7), (pg_temp.id('c02'), pg_temp.id('00a'), 30.3, -97.8),
  (pg_temp.id('c03'), pg_temp.id('00a'), 40.7, -74.0);
select is(jobs.usual_area(pg_temp.id('00a')), '{"lat": 30.3, "lng": -97.7, "text": null}'::jsonb,
          'Given picked addresses, then their middle, which one far away does not move');
insert into jobs.job_places (job_id, business_id, lat, lng)
  select pg_temp.id('c0' || n), pg_temp.id('00a'), 42.3, -71.0 from generate_series(4, 8) n;
set local session_replication_role = origin;
select is(jobs.usual_area(pg_temp.id('00a')), '{"lat": 30.3, "lng": -97.7, "text": null}'::jsonb,
          'Given places of jobs another business sent, then they do not move the middle');

select pg_temp.act_as('b00');
select throws_ok($$ select jobs.usual_area(pg_temp.id('00a')) $$, '42501', null,
                 'Given someone of no business, then it is refused');
select pg_temp.act_as('a00');
delete from identity.role_permissions where role_id = pg_temp.id('ad0') and permission_key in ('job.create', 'job.add_own');
select throws_ok($$ select jobs.usual_area(pg_temp.id('00a')) $$, '42501', null,
                 'Given a member who can not make jobs, then it is refused');
select is(
  (select string_agg(r, ',' order by r) from unnest(array['anon', 'authenticated', 'jovi_api']) r
    where has_function_privilege(r, 'jobs.usual_area(uuid)', 'EXECUTE')
       or has_function_privilege(r, 'identity.business_address_line(uuid)', 'EXECUTE')),
  'jovi_api', 'Only the API may ask'
);
select * from finish();
rollback;
