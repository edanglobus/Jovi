-- B897 acceptance: what is left for the business of the day's jobs. Read at a fixed moment.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000897' || lpad(short, 3, '0'))::uuid $$;

-- Without triggers: a done job can't be made in one step there.
set local session_replication_role = replica;

-- Olive owns Key Pro and does jobs too, Ann (70) and Ben (none set) are techs, Hal only sees every job.
insert into identity.users (id, name)
  select pg_temp.u(v.id), v.name
    from (values ('0a0', 'Olive'), ('0a1', 'Ann'), ('0a2', 'Ben'), ('0a8', 'Hal')) v(id, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent, tech_shares_tax) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York', 40, true);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1a8'), pg_temp.u('00a'), 'helper', 'Helper');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p where r.id = pg_temp.u('1a0')
  union all
  select pg_temp.u('00a'), pg_temp.u('1a1'), unnest(array['job.accept', 'job.update_status', 'balance.view_own'])
  union all
  select pg_temp.u('00a'), pg_temp.u('1a8'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0'), null),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1'), 70),
  (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1'), null),
  (pg_temp.u('00a'), pg_temp.u('0a8'), pg_temp.u('1a8'), null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, tech_percent) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60, null),
  (pg_temp.u('2a1'), pg_temp.u('00a'), 'safe', 'Safe', 'key', 60, 55);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110897', 'Kevin Brooks', 1);

-- Read on Friday 2026-12-18 at noon in New York (17:00 UTC). c1 Ann, open. c2 a type with 55, its job says 25, with
-- tax. c3 no tech. c4 Olive's own. c5 no price. c6 done today. c7 done, an imported one with no split. c8 canceled.
-- c9 tomorrow at 00:00. d0 today at 00:00. d1 deleted. d2 done at a loss.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, number,
                       duration_minutes, scheduled_at, status, status_changed_at, closed_at, tech_id,
                       quoted_price_cents, job_percent, tax_basis_points, amount_cents, business_share_cents,
                       tech_share_cents, payment_method, paid_to, tech_percent, import_id, deleted_at)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u(v.type), '1 Main St', pg_temp.u('0a0'),
         '2026-12-14 15:00Z', 1000 + v.n, 60, v.start, v.status, v.start,
         case when v.status in ('done', 'canceled') then v.start end, pg_temp.u(v.tech), v.price, v.percent, v.tax,
         case v.status when 'done' then v.price end, v.share,
         v.price - v.share, case when v.share is not null then 'cash' end,
         case when v.share is not null then 'business' end, case when v.share is not null then 60 end,
         case when v.status = 'done' and v.share is null then pg_temp.u('6a0') end, v.gone
    from (values
      ('0c1', 1, '2a0', '2026-12-18 18:00Z'::timestamptz, 'accepted', '0a1', 10000, null::int, null::int, null::int, null::timestamptz),
      ('0c2', 2, '2a1', '2026-12-18 18:00Z', 'on_the_way', '0a2', 20001, 25, 800, null, null),
      ('0c3', 3, '2a1', '2026-12-18 18:00Z', 'new', null, 0, null, null, null, null),
      ('0c4', 4, '2a0', '2026-12-18 18:00Z', 'accepted', '0a0', 5000, null, null, null, null),
      ('0c5', 5, '2a0', '2026-12-18 18:00Z', 'accepted', '0a1', null, null, null, null, null),
      ('0c6', 6, '2a0', '2026-12-18 14:00Z', 'done', '0a1', 15000, null, null, 6000, null),
      ('0c7', 7, '2a0', '2026-12-18 14:00Z', 'done', null, 9000, null, null, null, null),
      ('0c8', 8, '2a0', '2026-12-18 18:00Z', 'canceled', '0a1', 7000, null, null, null, null),
      ('0c9', 9, '2a0', '2026-12-19 05:00Z', 'accepted', '0a1', 7100, null, null, null, null),
      ('0d0', 10, '2a0', '2026-12-18 05:00Z', 'accepted', '0a1', 7200, null, null, null, null),
      ('0d1', 11, '2a0', '2026-12-18 18:00Z', 'new', null, 7300, null, null, null, '2026-12-18 16:00Z'),
      ('0d2', 12, '2a0', '2026-12-18 14:00Z', 'done', '0a1', 1000, null, null, 2500, null)
    ) v(id, n, type, start, status, tech, price, percent, tax, share, gone);
insert into jobs.job_parts (id, business_id, job_id, line, name, quantity, cost_cents, paid_by) values
  (gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('0c1'), 1, 'Lock', 1, 2000, 'business'),
  (gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('0c1'), 2, 'Key', 1, 500, 'tech'),
  (gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('0c6'), 1, 'Lock', 1, 1000, 'business'),
  (gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('0c6'), 2, 'Key', 1, 300, 'tech'),
  (gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('0d2'), 1, 'Lock', 1, 4000, 'business');
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true)
$$;
create function pg_temp.left_of(person text) returns jsonb language plpgsql as $$
begin
  perform pg_temp.sign_in(person);
  return jobs.left_today(pg_temp.u('00a'), '2026-12-18 17:00Z');
end
$$;
create function pg_temp.open_of(price integer) returns jsonb language sql as $$
  select x from jsonb_array_elements(pg_temp.left_of('0a0') -> 'open') x where (x ->> 'price_cents')::int = price
$$;

select is(pg_temp.left_of('0a0') -> 'done_cents', '3500',
  'Given done jobs, then their saved share without the parts the business paid: 5000 and a loss of 1500; one with no split counts 0');
select is((select string_agg(x ->> 'price_cents', ' ' order by (x ->> 'price_cents')::int)
             from jsonb_array_elements(pg_temp.left_of('0a0') -> 'open') x), '0 5000 7200 10000 20001',
  'Given the day in the business''s zone, then the open jobs with a price, from 00:00 to 00:00, no canceled or deleted one');
select is(pg_temp.open_of(10000), '{"price_cents": 10000, "parts_cents": 2500, "tax_basis_points": null, "job_percent": null,
  "job_type_percent": null, "tech_percent": 70, "business_percent": 40, "tech_shares_tax": true, "tech_owns": false}'::jsonb,
  'Given a tech''s job with parts, then their percent and all the parts typed so far');
select is(pg_temp.open_of(20001), '{"price_cents": 20001, "parts_cents": 0, "tax_basis_points": 800, "job_percent": 25,
  "job_type_percent": 55, "tech_percent": null, "business_percent": 40, "tech_shares_tax": true, "tech_owns": false}'::jsonb,
  'Given a job with its own percent and tax, then each percent and the tax, for the API to pick');
select is(pg_temp.open_of(5000) -> 'tech_owns', 'true', 'Given the owner''s own job, then it says the tech is an owner');
select is(pg_temp.left_of('0a8'), null, 'Given someone who sees every job but not the balances, then null');

select pg_temp.sign_in('0a0');
set local role jovi_api;
select ok((select b ?& array['left_today', 'totals', 'coming_up', 'unpaid'] from jobs.board(pg_temp.u('00a')) b),
  'the board answers it next to the old fields');
select throws_ok($$ select jobs.left_today('00000000-0000-0000-0000-00000089700a', now()) $$, '42501', null,
  'the API reads it only through the board');
reset role;

select * from finish();
rollback;
