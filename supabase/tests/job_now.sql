-- B902 acceptance: jobs.job_now says since when a job is late, and the phone of the tech who has it.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000902' || lpad(short, 3, '0'))::uuid $$;

set local session_replication_role = replica;
-- Olive owns Key Pro (0a), Ann is its tech, Lee too; Max sees every job but not the team. Bob owns Bob Locks (0b).
insert into identity.users (id, name, phone)
  select pg_temp.u(v.id), v.name, v.phone
    from (values ('0a0', 'Olive', null), ('0a1', 'Ann', '+12025550901'), ('0a2', 'Lee', null), ('0a3', 'Max', null), ('0a4', 'Kim', null), ('0a5', null, null), ('0b0', 'Bob', null)) v(id, name, phone);
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'), (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'), (pg_temp.u('1a2'), pg_temp.u('00a'), 'office', 'Office'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  (pg_temp.u('00a'), pg_temp.u('1a0'), 'job.view_all'), (pg_temp.u('00b'), pg_temp.u('1b0'), 'job.view_all'),
  (pg_temp.u('00a'), pg_temp.u('1a1'), 'job.update_status'),
  (pg_temp.u('00a'), pg_temp.u('1a0'), 'team.manage'), (pg_temp.u('00a'), pg_temp.u('1a2'), 'job.view_all'), (pg_temp.u('00b'), pg_temp.u('1b0'), 'team.manage');
insert into identity.memberships (business_id, user_id, role_id, deleted_at) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0'), null),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a3'), pg_temp.u('1a2'), null),
  (pg_temp.u('00a'), pg_temp.u('0a4'), pg_temp.u('1a0'), now()), (pg_temp.u('00a'), pg_temp.u('0a5'), pg_temp.u('1a1'), now()),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'), null);
-- 0c1 started 20 minutes ago and Ann has not set off, 0c2 started 5 minutes ago, 0c3 has no tech, 0c4 is done, 0c5 is deleted.
-- 0c6 is a job of 0a5, who left and was erased. Kim was an owner here and left.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes, status, tech_id, scheduled_at, deleted_at)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St', pg_temp.u('0a0'), v.n, 60, v.status,
         pg_temp.u(v.tech), date_trunc('minute', now()) - v.ago, v.gone
    from (values ('0c1', 1001, 'accepted', '0a1', interval '20 minutes', null::timestamptz), ('0c2', 1002, 'accepted', '0a1', '5 minutes', null),
                 ('0c3', 1003, 'new', null, '20 minutes', null), ('0c4', 1004, 'done', '0a1', '20 minutes', null),
                 ('0c5', 1005, 'accepted', '0a1', '20 minutes', now()),
                 ('0c6', 1006, 'accepted', '0a5', '20 minutes', null)) v(id, n, status, tech, ago, gone);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.now_of(person text, business text, job text) returns text language plpgsql as $$
declare answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  answer := jobs.job_now(pg_temp.u(business), pg_temp.u(job));
  return coalesce(round(extract(epoch from date_trunc('minute', now()) - (answer ->> 'late_since')::timestamptz) / 60)::text, '-')
         || ' ' || coalesce(answer ->> 'tech_phone', '-');
end
$$;
set local role jovi_api;

select is(pg_temp.now_of('0a0', '00a', '0c1'), '20 +12025550901', 'Given a tech who should be there, then late from the start, and their phone');
select is(pg_temp.now_of('0a0', '00a', '0c2'), '- +12025550901', 'Given 5 minutes, then not late yet, as on Today');
select is(pg_temp.now_of('0a0', '00a', '0c3'), '- -', 'Given a job with no tech, then neither');
select is(pg_temp.now_of('0a0', '00a', '0c4'), '- -', 'Given a job that is done, then neither');
select is(pg_temp.now_of('0a0', '00a', '0c5'), '- -', 'Given a deleted job, then nothing');
select is(pg_temp.now_of('0a3', '00a', '0c1'), '20 -', 'Given a person who may not manage the team, then no phone');
select is(pg_temp.now_of('0a1', '00a', '0c1'), '- -', 'Given a tech, then nothing');
select is(pg_temp.now_of('0b0', '00b', '0c1'), '- -', 'Given a job of business A asked under business B, then nothing');
select is(pg_temp.now_of('0b0', '00a', '0c1'), '- -', 'Given the owner of another business, then nothing');
select is(pg_temp.now_of('0a4', '00a', '0c1'), '- -', 'Given a person who left the business, then nothing');
select is(pg_temp.now_of('0a0', '00a', '0c6'), '20 -', 'Given a tech who was erased, then no phone');

reset role;
select * from finish();
rollback;
