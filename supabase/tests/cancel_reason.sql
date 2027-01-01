-- B992: why a job was canceled, for who sees every job and the customers. Spec: agent-os/specs/2027-01-01-2030-qa-new-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Olive owns Key Pro; Ann is its tech; Vic sees every job, but not the customers. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000992a0', '+15550099400', now()), ('00000000-0000-0000-0000-0000000992a1', '+15550099401', now()),
  ('00000000-0000-0000-0000-0000000992a5', '+15550099405', now()), ('00000000-0000-0000-0000-0000000992b0', '+15550099410', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000992a0', '+15550099400', 'Olive'), ('00000000-0000-0000-0000-0000000992a1', '+15550099401', 'Ann'),
  ('00000000-0000-0000-0000-0000000992a5', '+15550099405', 'Vic'), ('00000000-0000-0000-0000-0000000992b0', '+15550099410', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000009924a', 'Key Pro', 'America/New_York', 40), ('00000000-0000-0000-0000-00000009924b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000992ad', '00000000-0000-0000-0000-00000009924a', 'owner', 'Owner'), ('00000000-0000-0000-0000-0000000992ae', '00000000-0000-0000-0000-00000009924a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000992af', '00000000-0000-0000-0000-00000009924a', 'viewer', 'Viewer'), ('00000000-0000-0000-0000-0000000992bd', '00000000-0000-0000-0000-00000009924b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000009924a'::uuid, '00000000-0000-0000-0000-0000000992ad'::uuid, key from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000009924b', '00000000-0000-0000-0000-0000000992bd', key from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000009924a', '00000000-0000-0000-0000-0000000992ae', k from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000009924a', '00000000-0000-0000-0000-0000000992af', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000009924a', '00000000-0000-0000-0000-0000000992a0', '00000000-0000-0000-0000-0000000992ad', true), ('00000000-0000-0000-0000-00000009924a', '00000000-0000-0000-0000-0000000992a1', '00000000-0000-0000-0000-0000000992ae', true),
  ('00000000-0000-0000-0000-00000009924a', '00000000-0000-0000-0000-0000000992a5', '00000000-0000-0000-0000-0000000992af', true), ('00000000-0000-0000-0000-00000009924b', '00000000-0000-0000-0000-0000000992b0', '00000000-0000-0000-0000-0000000992bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000992e1', '00000000-0000-0000-0000-00000009924a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000992f1', '00000000-0000-0000-0000-00000009924a', '+15551112992', 'Carla', '1 Main St', 3);
-- c1 canceled with a reason. c2 canceled without one. c3 canceled, then deleted. c4 accepted.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000992c' || n)::uuid, '00000000-0000-0000-0000-00000009924a', '00000000-0000-0000-0000-0000000992f1', '00000000-0000-0000-0000-0000000992e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000992a0'
    from generate_series(1, 4) n;
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000992a1' where business_id = '00000000-0000-0000-0000-00000009924a';
update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000000992a0',
       cancel_reason = case when id = '00000000-0000-0000-0000-0000000992c2' then null else 'Customer canceled' end
 where id in ('00000000-0000-0000-0000-0000000992c1', '00000000-0000-0000-0000-0000000992c2', '00000000-0000-0000-0000-0000000992c3');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000992c3';
grant usage on schema extensions to jovi_api;

create function pg_temp.reason_for(person uuid, job uuid, business uuid default '00000000-0000-0000-0000-00000009924a')
returns text language plpgsql as $$
declare
  reason text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  set local role jovi_api;
  reason := jobs.cancel_reason(business, job);
  reset role;
  return reason;
end
$$;

select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992a0', '00000000-0000-0000-0000-0000000992c1'), 'Customer canceled',
  'Given a canceled job, when the owner reads why, then it is the reason word for word');
select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992a0', '00000000-0000-0000-0000-0000000992c2'), null, 'Given no reason was written, then there is none');
select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992a0', '00000000-0000-0000-0000-0000000992c3'), null, 'Given a deleted job, then there is none');
select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992a0', '00000000-0000-0000-0000-0000000992c4'), null, 'Given an open job, then there is none');
select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992a1', '00000000-0000-0000-0000-0000000992c1'), null,
  'Given a tech, who does not see every job, then there is none');
select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992a5', '00000000-0000-0000-0000-0000000992c1'), null,
  'Given a person who sees every job but not the customers, then there is none');
select is(pg_temp.reason_for('00000000-0000-0000-0000-0000000992b0', '00000000-0000-0000-0000-0000000992c1'), null,
  'Given an owner of another business, then there is none');

select * from finish();
rollback;
