-- B185: jobs.stored_job_number, the job number for a stored close or correct answer.
-- Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere ("Stored answers", "Permissions")
begin;
set local check_function_bodies = off;
create extension if not exists pgtap with schema extensions;
select plan(5);

create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-000' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- Lou (1) owns A (business 1), Mike (10) and Tom (11) are techs in A. Bea (2) owns B (business 2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555100' || lpad(n, 4, '0'), now() from unnest(array['1','2','10','11']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555100' || lpad(n, 4, '0'), nm
    from unnest(array['1','2','10','11'], array['Lou','Bea','Mike','Tom']) as t(n, nm);
create function pg_temp.biz(n text) returns void language plpgsql as $$
begin
  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (pg_temp.u('b', n), 'Biz ' || n, 'America/Chicago', 40);
  insert into identity.roles (id, business_id, key, name) values
    (pg_temp.u('f', n || '1'), pg_temp.u('b', n), 'owner', 'Owner');
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select pg_temp.u('b', n), pg_temp.u('f', n || '1'), key from identity.permissions;
  insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
    (pg_temp.u('d', n), pg_temp.u('b', n), 'car_lockout', 'Car lockout', 'car', 30);
end $$;
select pg_temp.biz('1'), pg_temp.biz('2');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.u('b', '1'), pg_temp.u('a', '1'), pg_temp.u('f', '11'), null),
  (pg_temp.u('b', '2'), pg_temp.u('a', '2'), pg_temp.u('f', '21'), null),
  (pg_temp.u('b', '1'), pg_temp.u('a', '10'), pg_temp.u('f', '11'), 30),
  (pg_temp.u('b', '1'), pg_temp.u('a', '11'), pg_temp.u('f', '11'), 30);

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

select pg_temp.as_caller('1');
select jobs.create_job(pg_temp.u('e', '1'), pg_temp.u('b', '1'), '+15557000001', 'Carla',
  '1 Main St', pg_temp.u('d', '1'), null, false, null, null, null, '{}', true);
reset role;

-- Mike's stored answer for key c1 names job e1 and has no number (saved before B185). Bea holds
-- the same key value in her own business.
insert into platform.idempotency_keys (business_id, user_id, key, request_hash, answer) values
  (pg_temp.u('b', '1'), pg_temp.u('a', '10'), pg_temp.u('c', '1'), repeat('a', 64),
   jsonb_build_object('job', jsonb_build_object('id', pg_temp.u('e', '1')))),
  (pg_temp.u('b', '1'), pg_temp.u('a', '10'), pg_temp.u('c', '2'), repeat('a', 64),
   jsonb_build_object('job', jsonb_build_object('id', 'not-a-uuid'))),
  (pg_temp.u('b', '2'), pg_temp.u('a', '2'), pg_temp.u('c', '1'), repeat('a', 64),
   jsonb_build_object('job', jsonb_build_object('id', pg_temp.u('e', '1'))));

create temp table seen (name text primary key, n integer);
grant insert on seen to jovi_api;
select pg_temp.as_caller('10');
insert into seen values
  ('own', jobs.stored_job_number(pg_temp.u('b', '1'), pg_temp.u('c', '1'))),
  ('no_key', jobs.stored_job_number(pg_temp.u('b', '1'), pg_temp.u('c', '9'))),
  ('bad_id', jobs.stored_job_number(pg_temp.u('b', '1'), pg_temp.u('c', '2')));
select pg_temp.as_caller('11');
insert into seen values
  ('tom_mikes', jobs.stored_job_number(pg_temp.u('b', '1'), pg_temp.u('c', '1')));
select pg_temp.as_caller('2');
insert into seen values
  ('b_in_a', jobs.stored_job_number(pg_temp.u('b', '1'), pg_temp.u('c', '1'))),
  ('b_in_b', jobs.stored_job_number(pg_temp.u('b', '2'), pg_temp.u('c', '1')));
reset role;

select is((select n from seen where name = 'own'),
  (select number from jobs.jobs where id = pg_temp.u('e', '1')),
  'Given a close answer stored before this change (no `number`), when its caller asks with the key, then they get the job''s number');
select is((select n from seen where name = 'no_key'), null,
  'Given a key the caller never stored, when they ask with it, then they get no number');
select is((select array_agg(n order by name) from seen where name like 'b_in_%'),
  array[null, null]::integer[],
  'Given business A''s job and a user of business B, when B asks with a key naming it, then they get no number');

select is((select n from seen where name = 'tom_mikes'), null,
  'Given Mike''s stored key, when Tom, another tech in the same business, asks with it, then he gets no number');
select is((select n from seen where name = 'bad_id'), null,
  'Given a stored answer whose job id is not a uuid, when its caller asks, then they get no number and no error');

select * from finish();
rollback;
