-- B901 acceptance: jobs.job_history says what happened to one job, step by step.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000901' || lpad(short, 3, '0'))::uuid $$;

set local session_replication_role = replica;
-- Olive owns Key Pro (0a), Ann is its tech, Lee left it. Bob owns Bob Locks (0b).
insert into identity.users (id, name)
  select pg_temp.u(v.id), v.name
    from (values ('0a0', 'Olive'), ('0a1', 'Ann'), ('0a2', 'Lee'), ('0b0', 'Bob')) v(id, name);
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'), (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  (pg_temp.u('00a'), pg_temp.u('1a0'), 'job.view_all'), (pg_temp.u('00b'), pg_temp.u('1b0'), 'job.view_all'),
  (pg_temp.u('00a'), pg_temp.u('1a1'), 'job.accept');
insert into identity.memberships (business_id, user_id, role_id, deleted_at) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0'), null),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1'), now()),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'), null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, deleted_at)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St', pg_temp.u('0a0'), v.n, 60, v.gone
    from (values ('0c1', 1001, null::timestamptz), ('0c2', 1002, now()), ('0c3', 1003, null)) v(id, n, gone);
-- Two at the same moment keep the order they were written in.
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, occurred_at, lat, lng, accuracy_m) values
  (pg_temp.u('00a'), pg_temp.u('0c1'), null, 'new', pg_temp.u('0a0'), '2026-12-18 14:00Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'new', 'accepted', pg_temp.u('0a2'), '2026-12-18 14:05Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'accepted', 'on_the_way', pg_temp.u('0a1'), '2026-12-18 14:05Z', 40.1, -73.9, 12),
  (pg_temp.u('00a'), pg_temp.u('0c1'), 'on_the_way', 'arrived', null, '2026-12-18 15:00Z', null, null, null),
  (pg_temp.u('00a'), pg_temp.u('0c2'), null, 'new', pg_temp.u('0a0'), '2026-12-18 14:00Z', null, null, null);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.history(person text, business text, job text) returns jsonb language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  return jobs.job_history(pg_temp.u(business), pg_temp.u(job));
end
$$;
create function pg_temp.lines(answer jsonb) returns text language sql as $$
  select string_agg((x ->> 'to') || ' ' || coalesce(x ->> 'by_name', '-'), ', ' order by o)
    from jsonb_array_elements(answer -> 'events') with ordinality l(x, o)
$$;
set local role jovi_api;

select is(pg_temp.lines(pg_temp.history('0a0', '00a', '0c1')), 'arrived -, on_the_way Ann, accepted -, new Olive',
  'Given a job''s steps, then the newest first with who made each; nobody and a person who left have no name');
select ok(pg_temp.history('0a0', '00a', '0c1')::text !~ '40\.1|73\.9|lat|accuracy',
  'Given a step with a GPS point, then the point is not in the answer');
select is(pg_temp.history('0a0', '00a', '0c3'), '{"outcome": "found", "events": []}', 'Given a job with no steps saved, then an empty list');
select is(pg_temp.history('0a1', '00a', '0c1'), '{"outcome": "not_found"}', 'Given a tech, then not_found');
select is(pg_temp.history('0b0', '00a', '0c1'), '{"outcome": "not_found"}', 'Given the owner of another business, then not_found');
select is(pg_temp.history('0b0', '00b', '0c1'), '{"outcome": "not_found"}',
  'Given a job of business A asked under business B, then not_found');
select is(pg_temp.history('0a0', '00a', '0c2'), '{"outcome": "not_found"}', 'Given a deleted job, then not_found');

reset role;
select * from finish();
rollback;
