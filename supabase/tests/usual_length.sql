-- B1024 acceptance: a tech reads the usual length of the job they have, and a link says both lengths.
-- Spec: agent-os/specs/2027-01-02-0805-length-only-when-set
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000001024' || lpad(short, 3, '0'))::uuid $$;

set local session_replication_role = replica;
-- Ann and Lee are techs of Key Pro (0a), Max may not work jobs. Bob owns Bob Locks (0b).
insert into identity.users (id, name)
  select pg_temp.u(v.id), v.name from (values ('0a1', 'Ann'), ('0a2', 'Lee'), ('0a3', 'Max'), ('0b0', 'Bob')) v(id, name);
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'), (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'), (pg_temp.u('1a2'), pg_temp.u('00a'), 'off', 'Off'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  (pg_temp.u('00a'), pg_temp.u('1a1'), 'job.update_status'), (pg_temp.u('00b'), pg_temp.u('1b0'), 'job.update_status');
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1')), (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1')),
  (pg_temp.u('00a'), pg_temp.u('0a3'), pg_temp.u('1a2')), (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 30);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, status, tech_id, accepted_at)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St', pg_temp.u('0a1'), v.n, 120, v.status,
         pg_temp.u(v.tech), now()
    from (values ('0c1', 1001, 'accepted', '0a1'), ('0c2', 1002, 'done', '0a1'), ('0c3', 1003, 'accepted', '0a3')) v(id, n, status, tech);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

select is((dispatch.link_facts(pg_temp.u('00a'), pg_temp.u('0c1')) ->> 'duration_minutes')
          || ' ' || (dispatch.link_facts(pg_temp.u('00a'), pg_temp.u('0c1')) ->> 'usual_minutes'), '120 30',
  'Given a job of 2 hours whose type takes 30 min, then a link knows both');

create function pg_temp.usual(person text, business text, job text) returns integer language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  return jobs.own_usual_length(pg_temp.u(business), pg_temp.u(job));
end
$$;
set local role jovi_api;

select is(pg_temp.usual('0a1', '00a', '0c1'), 30, 'Given their own active job, then the usual length of its type');
select is(pg_temp.usual('0a2', '00a', '0c1'), null, 'Given the job of another tech, then nothing');
select is(pg_temp.usual('0a1', '00a', '0c2'), null, 'Given a job that is done, then nothing');
select is(pg_temp.usual('0a3', '00a', '0c3'), null, 'Given a person who may not work jobs, then nothing');
select is(pg_temp.usual('0b0', '00b', '0c1'), null, 'Given a job of business A asked under business B, then nothing');
select is(pg_temp.usual('0b0', '00a', '0c1'), null, 'Given the owner of another business, then nothing');

reset role;
select * from finish();
rollback;
