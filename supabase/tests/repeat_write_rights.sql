-- B407: jobs.closed_job and jobs.corrected_job, the fresh read behind a repeated close or correct.
-- Spec: agent-os/specs/2026-12-22-2106-repeat-write-rights ("Permissions")
-- The route lines are in apps/api/src/platform/idempotency.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-407' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- Lou (1) owns A (business 1); Mike (10) and Tom (11) are its techs, Hal (12) may only take
-- offers. Bea (2) owns B (business 2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555407' || lpad(n, 4, '0'), now()
    from unnest(array['1', '2', '10', '11', '12']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555407' || lpad(n, 4, '0'), nm
    from unnest(array['1', '2', '10', '11', '12'], array['Lou', 'Bea', 'Mike', 'Tom', 'Hal']) as t(n, nm);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('b', '1'), 'Biz A', 'America/Chicago', 40),
  (pg_temp.u('b', '2'), 'Biz B', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('f', '1'), pg_temp.u('b', '1'), 'owner', 'Owner'),
  (pg_temp.u('f', '2'), pg_temp.u('b', '2'), 'owner', 'Owner'),
  (pg_temp.u('f', '3'), pg_temp.u('b', '1'), 'technician', 'Technician'),
  (pg_temp.u('f', '4'), pg_temp.u('b', '1'), 'helper', 'Helper');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', n), pg_temp.u('f', n), key
    from identity.permissions, unnest(array['1', '2']) n
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '3'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '4'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.u('b', '1'), pg_temp.u('a', '1'), pg_temp.u('f', '1'), null),
  (pg_temp.u('b', '2'), pg_temp.u('a', '2'), pg_temp.u('f', '2'), null),
  (pg_temp.u('b', '1'), pg_temp.u('a', '10'), pg_temp.u('f', '3'), 30),
  (pg_temp.u('b', '1'), pg_temp.u('a', '11'), pg_temp.u('f', '3'), 30),
  (pg_temp.u('b', '1'), pg_temp.u('a', '12'), pg_temp.u('f', '4'), 30);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('d', '1'), pg_temp.u('b', '1'), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.u('c', '1'), pg_temp.u('b', '1'), '+15554071111', 'Carla', '1 Main St', 4);

-- Mike's jobs in A, all arrived: 1 will be done, 2 stays open, 3 canceled, 4 done then deleted.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', '1'), pg_temp.u('d', '1'), '1 Main St',
         pg_temp.u('a', '1')
    from unnest(array['1', '2', '3', '4']) n;
update jobs.jobs set tech_id = pg_temp.u('a', '10') where business_id = pg_temp.u('b', '1');
update jobs.jobs set status = 'accepted' where business_id = pg_temp.u('b', '1');
update jobs.jobs set status = 'on_the_way' where business_id = pg_temp.u('b', '1');
update jobs.jobs set status = 'arrived' where business_id = pg_temp.u('b', '1');

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

select pg_temp.as_caller('10');
select jobs.close_job(pg_temp.u('b', '1'), pg_temp.u('e', n), 'done', jsonb_build_object(
    'amount_cents', 20000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
    'tech_percent', 30, 'tech_share_cents', 6000, 'business_share_cents', 14000,
    'balance_change_cents', -14000), null)
  from unnest(array['1', '4']) n;
select jobs.close_job(pg_temp.u('b', '1'), pg_temp.u('e', '3'), 'customer_canceled', null, 'No one home');
reset role;
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '4');

-- What the person gets for a job from the function: its outcome, or the SQLSTATE it raises.
create function pg_temp.ask(person text, fn text, business text, job text) returns text
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  execute format('select jobs.%I($1, $2)', fn) into answer
    using pg_temp.u('b', business), pg_temp.u('e', job);
  reset role;
  return answer ->> 'outcome';
exception when others then
  reset role;
  return sqlstate;
end
$$;

select is(
  jsonb_build_object(
    'its tech', pg_temp.ask('10', 'closed_job', '1', '1'),
    'another tech', pg_temp.ask('11', 'closed_job', '1', '1'),
    'B with business A', pg_temp.ask('2', 'closed_job', '1', '1'),
    'B with business B', pg_temp.ask('2', 'closed_job', '2', '1')),
  '{"its tech": "found", "another tech": "not_found", "B with business A": "42501", "B with business B": "not_found"}',
  'Given the tech of a closed job, when `jobs.closed_job` is called, then found; another tech gets `not_found`; a person of business B gets 42501 with business A, and `not_found` with their own business and A''s job');

-- Lou shows that corrected_job does answer, so the refusal is about the right.
select is(
  jsonb_build_object(
    'closed_job without job.close', pg_temp.ask('12', 'closed_job', '1', '1'),
    'corrected_job without the right', pg_temp.ask('10', 'corrected_job', '1', '1'),
    'corrected_job with it', pg_temp.ask('1', 'corrected_job', '1', '1')),
  '{"closed_job without job.close": "42501", "corrected_job without the right": "42501", "corrected_job with it": "found"}',
  'Given a caller without `job.close`, when `jobs.closed_job` is called, then 42501; without `job.change_amount_after_close`, `jobs.corrected_job` raises 42501');

select is(
  jsonb_build_object(
    'closed_job open', pg_temp.ask('10', 'closed_job', '1', '2'),
    'closed_job deleted', pg_temp.ask('10', 'closed_job', '1', '4'),
    'corrected_job open', pg_temp.ask('1', 'corrected_job', '1', '2'),
    'corrected_job canceled', pg_temp.ask('1', 'corrected_job', '1', '3'),
    'corrected_job deleted', pg_temp.ask('1', 'corrected_job', '1', '4')),
  '{"closed_job open": "not_found", "closed_job deleted": "not_found", "corrected_job open": "not_found", "corrected_job canceled": "not_found", "corrected_job deleted": "not_found"}',
  'Given an open or deleted job, when `jobs.closed_job` is called, then `not_found`; for an open, canceled or deleted job, `jobs.corrected_job` answers `not_found`');

-- Grantee 0 is everyone (public); the owner's own right is left out.
select is(
  (select array_agg(p.proname || ' ' || case a.grantee when 0 then 'public' else a.grantee::regrole::text end
                    order by p.proname, a.grantee)
     from pg_proc p
     cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.pronamespace = 'jobs'::regnamespace and p.proname in ('closed_job', 'corrected_job')
      and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner),
  array['closed_job jovi_api', 'corrected_job jovi_api'],
  'Given the two functions, when their grants are read, then only `jovi_api` may run them');

select * from finish();
rollback;
