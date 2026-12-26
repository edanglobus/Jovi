-- B761 acceptance: taken jobs that start after today, for Coming up on Today. Read at a fixed moment.
-- Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000751' || lpad(short, 3, '0'))::uuid $$;

-- Seed without triggers: jobs are written straight in their state.
set local session_replication_role = replica;
-- Olive owns Key Pro (0a), Bob owns Bob Locks (0b). Hal sees every job but no customer.
insert into identity.users (id, phone, name) values
  (pg_temp.u('0a0'), '+15557510010', 'Olive'), (pg_temp.u('0a1'), '+15557510011', 'Ann'),
  (pg_temp.u('0a8'), '+15557510018', 'Hal'), (pg_temp.u('0b0'), '+15557510020', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1a8'), pg_temp.u('00a'), 'helper', 'Helper'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p
   where r.id in (pg_temp.u('1a0'), pg_temp.u('1b0'))
  union all
  select pg_temp.u('00a'), pg_temp.u('1a1'), k from unnest(array['job.accept', 'job.update_status']) k
  union all
  select pg_temp.u('00a'), pg_temp.u('1a8'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0')),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1')),
  (pg_temp.u('00a'), pg_temp.u('0a8'), pg_temp.u('1a8')),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.u('2b0'), pg_temp.u('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110751', 'Kevin Brooks', 1),
  (pg_temp.u('3b0'), pg_temp.u('00b'), '+15551110751', 'Other Kevin', 1);

create function pg_temp.add_job(id text, biz text, status text, start timestamptz, n int,
                                gone timestamptz default null)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         number, duration_minutes, scheduled_at, status, status_changed_at, tech_id,
                         closed_at, deleted_at)
  values (pg_temp.u(id), pg_temp.u('00' || biz), pg_temp.u('3' || biz || '0'), pg_temp.u('2' || biz || '0'),
          '1 Main St', pg_temp.u('0' || biz || '0'), '2026-12-14 15:00Z', n, 60, start, status,
          '2026-12-18 13:00Z',
          case when status not in ('new', 'offered', 'canceled') then pg_temp.u('0a1') end,
          case when status in ('done', 'canceled') then '2026-12-18 13:00Z'::timestamptz end, gone)
$$;
-- Read on Friday 2026-12-18 at noon in New York (17:00 UTC). c2 starts at 23:00 today there, which
-- is Saturday in UTC. c1 is next week, c3 tomorrow just after midnight.
select pg_temp.add_job(v.id, v.biz, v.status, v.start, v.n, v.gone)
  from (values
    ('0c1', 'a', 'accepted', '2026-12-25 15:00Z'::timestamptz, 1001, null::timestamptz),
    ('0c2', 'a', 'accepted', '2026-12-19 04:00Z', 1002, null),
    ('0c3', 'a', 'accepted', '2026-12-19 05:00Z', 1003, null),
    ('0c4', 'a', 'new', '2026-12-20 15:00Z', 1004, null),
    ('0c5', 'a', 'offered', '2026-12-20 15:00Z', 1005, null),
    ('0c6', 'a', 'on_the_way', '2026-12-20 15:00Z', 1006, null),
    ('0c7', 'a', 'done', '2026-12-20 15:00Z', 1007, null),
    ('0c8', 'a', 'canceled', '2026-12-20 15:00Z', 1008, null),
    ('0c9', 'a', 'accepted', '2026-12-20 15:00Z', 1009, '2026-12-18 12:00Z'),
    ('0e1', 'b', 'accepted', '2026-12-20 15:00Z', 1001, null)
  ) v(id, biz, status, start, n, gone);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true)
$$;
-- Until the function exists each test fails on its own, not the whole file.
create function pg_temp.coming_up(person text, business text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.sign_in(person);
  execute 'select jobs.coming_up($1, $2)' into answer
    using pg_temp.u(business), '2026-12-18 17:00Z'::timestamptz;
  return answer;
exception when undefined_function then
  return '{"jobs": [{"id": "jobs.coming_up is missing"}]}';
end
$$;
create function pg_temp.ids(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(right(x ->> 'id', 2), ' ' order by o), '')
    from jsonb_array_elements(answer -> 'jobs') with ordinality l(x, o)
$$;

select is(pg_temp.ids(pg_temp.coming_up('0a0', '00a')), 'c3 c1',
  'Given an accepted job tomorrow and one next week, then `comingUp` lists both, the earliest first; today''s late job by the business time zone and jobs that are new, offered, on the way, done, canceled or deleted are not there');
select is(pg_temp.coming_up('0a0', '00a') -> 'count', '2', '... with the count');
select is(pg_temp.coming_up('0a0', '00a') #>> '{jobs,0,customer_name}', 'Kevin Brooks',
  'Given an owner, then the customer''s name shows');
select is(pg_temp.coming_up('0a8', '00a') #> '{jobs,0,customer_name}', 'null',
  'Given no `customer.view`, then the name is null');
select is(pg_temp.ids(pg_temp.coming_up('0b0', '00b')), 'e1',
  'Given another business''s jobs, then none show');

set local session_replication_role = replica;
select pg_temp.add_job('0f' || to_hex(n), 'a', 'accepted', '2026-12-26 15:00Z'::timestamptz + make_interval(hours => n), 1100 + n)
  from generate_series(0, 9) n;
set local session_replication_role = origin;
select is(array[jsonb_array_length(pg_temp.coming_up('0a0', '00a') -> 'jobs'),
                (pg_temp.coming_up('0a0', '00a') ->> 'count')::integer], array[10, 12],
  'Given 12 such jobs, then 10 are listed and the count is 12');

select pg_temp.sign_in('0a0');
set local role jovi_api;
select ok(jobs.board(pg_temp.u('00a')) ? 'coming_up', 'Given an owner, when the board is read, then it has coming_up');
select throws_ok($$ select jobs.coming_up(pg_temp.u('00a'), now()) $$, '42501', null,
  'Given the API role, when it calls the door itself, then it is refused');
reset role;
select * from finish();
rollback;
