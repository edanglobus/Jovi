-- B903 acceptance: jobs.own_step_times says when the tech passed each step of the job they have.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000903' || lpad(short, 3, '0'))::uuid $$;

set local session_replication_role = replica;
-- Olive owns Key Pro (0a), Ann is its tech, Lee too. Bob owns Bob Locks (0b).
insert into identity.users (id, name)
  select pg_temp.u(v.id), v.name
    from (values ('0a0', 'Olive'), ('0a1', 'Ann'), ('0a2', 'Lee'), ('0a3', 'Max'), ('0a4', 'Kim'), ('0b0', 'Bob')) v(id, name);
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'), (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'), (pg_temp.u('1a2'), pg_temp.u('00a'), 'off', 'Off'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  (pg_temp.u('00a'), pg_temp.u('1a0'), 'job.view_all'), (pg_temp.u('00b'), pg_temp.u('1b0'), 'job.view_all'),
  (pg_temp.u('00a'), pg_temp.u('1a1'), 'job.update_status'),
  (pg_temp.u('00a'), pg_temp.u('1a0'), 'job.update_status'), (pg_temp.u('00b'), pg_temp.u('1b0'), 'job.update_status');
insert into identity.memberships (business_id, user_id, role_id, deleted_at) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0'), null),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a3'), pg_temp.u('1a2'), null),
  (pg_temp.u('00a'), pg_temp.u('0a4'), pg_temp.u('1a1'), now()),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'), null);
-- 0c1 was Lee's, who set off, then it was moved to Ann. 0c2 is done, 0c3 is deleted, 0c4 is Max's, who may not work jobs.
-- 0c5 is Kim's, who left the business. Ann gave 0c6 back. 0c7 is Ann's with no time of her yes.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, status, tech_id, accepted_at, deleted_at)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St', pg_temp.u('0a0'), v.n, 60, v.status,
         pg_temp.u(v.tech), v.yes, v.gone
    from (values ('0c1', 1001, 'on_the_way', '0a1', null::timestamptz, timestamptz '2026-12-18 14:30Z'), ('0c2', 1002, 'done', '0a1', null, '2026-12-18 14:30Z'),
                 ('0c3', 1003, 'accepted', '0a1', now(), '2026-12-18 14:30Z'), ('0c4', 1004, 'accepted', '0a3', null, '2026-12-18 14:30Z'),
                 ('0c5', 1005, 'accepted', '0a4', null, '2026-12-18 14:30Z'), ('0c6', 1006, 'new', null, null, null),
                 ('0c7', 1007, 'on_the_way', '0a1', null, null)) v(id, n, status, tech, gone, yes);
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, occurred_at, lat, lng, accuracy_m) values
  (pg_temp.u('00a'), pg_temp.u('0c1'), null, 'new', pg_temp.u('0a0'), '2026-12-18 14:00Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'new', 'accepted', pg_temp.u('0a2'), '2026-12-18 14:05Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'accepted', 'on_the_way', pg_temp.u('0a2'), '2026-12-18 14:10Z', 40.1, -73.9, 12),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'on_the_way', 'arrived', pg_temp.u('0a2'), '2026-12-18 14:20Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'new', 'accepted', pg_temp.u('0a0'), '2026-12-18 14:30Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'accepted', 'on_the_way', pg_temp.u('0a1'), '2026-12-18 15:00Z', 40.1, -73.9, 12),
  (pg_temp.u('00a'), pg_temp.u('0c6'), 'new', 'accepted', pg_temp.u('0a1'), '2026-12-18 14:30Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c7'), 'accepted', 'on_the_way', pg_temp.u('0a2'), '2026-12-18 14:10Z', null, null, null);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.times(person text, business text, job text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  return (select coalesce(string_agg((x ->> 'to') || ' ' || to_char((x ->> 'at')::timestamptz at time zone 'UTC', 'HH24:MI'), ', ' order by o), 'none')
            from jsonb_array_elements(jobs.own_step_times(pg_temp.u(business), pg_temp.u(job))) with ordinality l(x, o));
end
$$;
create function pg_temp.keys() returns text language sql as $$
  select string_agg(distinct k, ' ' order by k)
    from jsonb_array_elements(jobs.own_step_times(pg_temp.u('00a'), pg_temp.u('0c1'))) x, jsonb_object_keys(x) k
$$;
set local role jovi_api;

select is(pg_temp.times('0a1', '00a', '0c1'), 'accepted 14:30, on_the_way 15:00',
  'Given their job, then when they passed each step; what the tech before them did is left out');
select is(pg_temp.keys(), 'at to', 'Given a step with a GPS point, then only the step and its time are in the answer');
select is(pg_temp.times('0a2', '00a', '0c1'), 'none', 'Given the tech who had the job before, then nothing');
select is(pg_temp.times('0a0', '00a', '0c1'), 'none', 'Given the owner, whose job it is not, then nothing');
select is(pg_temp.times('0a1', '00a', '0c2'), 'none', 'Given a job that is done, then nothing');
select is(pg_temp.times('0a1', '00a', '0c3'), 'none', 'Given a deleted job, then nothing');
select is(pg_temp.times('0a3', '00a', '0c4'), 'none', 'Given a person who may not work jobs, then nothing');
select is(pg_temp.times('0b0', '00b', '0c1'), 'none', 'Given a job of business A asked under business B, then nothing');
select is(pg_temp.times('0b0', '00a', '0c1'), 'none', 'Given the owner of another business, then nothing');
select is(pg_temp.times('0a4', '00a', '0c5'), 'none', 'Given a person who left the business, then nothing');
select is(pg_temp.times('0a1', '00a', '0c6'), 'none', 'Given a tech who gave the job back, then nothing');
select is(pg_temp.times('0a1', '00a', '0c7'), 'none', 'Given a job that never says when they took it, then nothing');

reset role;
select * from finish();
rollback;
