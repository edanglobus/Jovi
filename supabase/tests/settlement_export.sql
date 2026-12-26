-- B71 acceptance: one settlement read for its Excel export, read-only, caller checked live.
-- Spec: agent-os/specs/2026-12-15-0800-monthly-archive
-- The API calls analytics.settlement_export(business, settlement) as the role jovi_api, with the
-- caller's token claims set. It answers {"outcome": "not_found"} or {"outcome": "ok", "time_zone",
-- "settlement" (the same row ledger.settlement_view answers), "tech_name", "moves": [{"id", "job_id", "kind",
-- "cents", "created_at", "job_type"}] newest first, "jobs": [{"id", "closed_at", "job_type",
-- "customer_name", "amount_cents", "move_cents"}] closed newest first}.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

select has_function('analytics', 'settlement_export', array['uuid', 'uuid'],
  'analytics.settlement_export(business, settlement) exists');

-- Olive owns Key Pro (New York); Ann and Dan are its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000072a0', '+15550007210', now()),
  ('00000000-0000-0000-0000-0000000072a1', '+15550007211', now()),
  ('00000000-0000-0000-0000-0000000072a3', '+15550007213', now()),
  ('00000000-0000-0000-0000-0000000072b0', '+15550007220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000072a0', '+15550007210', 'Olive'),
  ('00000000-0000-0000-0000-0000000072a1', '+15550007211', 'Ann'),
  ('00000000-0000-0000-0000-0000000072a3', '+15550007213', 'Dan'),
  ('00000000-0000-0000-0000-0000000072b0', '+15550007220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000720a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000720b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000072ad', '00000000-0000-0000-0000-00000000720a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000072ae', '00000000-0000-0000-0000-00000000720a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000072bd', '00000000-0000-0000-0000-00000000720b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.key = 'owner' and r.business_id::text like '00000000-0000-0000-0000-0000000072%'
  union all
  select '00000000-0000-0000-0000-00000000720a', '00000000-0000-0000-0000-0000000072ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000000720a', '00000000-0000-0000-0000-0000000072a0', '00000000-0000-0000-0000-0000000072ad'),
  ('00000000-0000-0000-0000-00000000720a', '00000000-0000-0000-0000-0000000072a1', '00000000-0000-0000-0000-0000000072ae'),
  ('00000000-0000-0000-0000-00000000720a', '00000000-0000-0000-0000-0000000072a3', '00000000-0000-0000-0000-0000000072ae'),
  ('00000000-0000-0000-0000-00000000720b', '00000000-0000-0000-0000-0000000072b0', '00000000-0000-0000-0000-0000000072bd');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000072e1', '00000000-0000-0000-0000-00000000720a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000072e2', '00000000-0000-0000-0000-00000000720a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000072e3', '00000000-0000-0000-0000-00000000720b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000072f1', '00000000-0000-0000-0000-00000000720a', '+15551117211', 'Carla', '1 Main St', 3),
  ('00000000-0000-0000-0000-0000000072f3', '00000000-0000-0000-0000-00000000720b', '+15553337211', 'Bea', null, 1);

create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000072' || n)::uuid
$$;

create function pg_temp.done(n text, business text, job_type text, customer text, tech text,
                             amount bigint, closed timestamptz) returns void language plpgsql as $$
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  values (pg_temp.id(done.n), pg_temp.id(done.business), pg_temp.id(done.customer), pg_temp.id(done.job_type),
          '1 Main St', pg_temp.id(done.tech), '2026-08-01 12:00Z');
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'card', paid_to = 'business',
         tech_percent = 40, tech_share_cents = done.amount * 4 / 10, business_share_cents = done.amount - done.amount * 4 / 10,
         closed_at = done.closed, closed_by = pg_temp.id(done.tech)
   where id = pg_temp.id(done.n);
end
$$;

create function pg_temp.move(n text, business text, tech text, job text, kind text, cents bigint, at timestamptz)
returns void language sql as $$
  insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_at)
  values (pg_temp.id(move.n), pg_temp.id(move.business), pg_temp.id(move.tech), pg_temp.id(move.job),
          move.kind, move.cents, move.at)
$$;

create function pg_temp.settle(n text, business text, tech text, moves text[]) returns void
language sql as $$
  insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_by, closed_at)
  select pg_temp.id(settle.n), pg_temp.id(settle.business), pg_temp.id(settle.tech), sum(e.cents), count(*),
         pg_temp.id('a0'), now()
    from ledger.entries e where e.id = any (select pg_temp.id(m) from unnest(settle.moves) m);
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select pg_temp.id(settle.business), pg_temp.id(settle.n), pg_temp.id(m) from unnest(settle.moves) m;
$$;

-- Ann's settlement s1 holds 3 moves on 2 jobs: c1 (Car lockout, $183.75, closed 3 days ago) with
-- its job move $73.50 and a correction of -$10.00, and c2 (Rekey, $40.00, closed a minute ago)
-- with its job move $16.00. Dan's settlement s2 holds c3. Bob's settlement sb holds cb.
select pg_temp.done('c1', '0a', 'e1', 'f1', 'a1', 18375, now() - interval '3 days');
select pg_temp.done('c2', '0a', 'e2', 'f1', 'a1', 4000, now() - interval '1 minute');
select pg_temp.done('c3', '0a', 'e1', 'f1', 'a3', 5000, now() - interval '2 days');
select pg_temp.done('cb', '0b', 'e3', 'f3', 'b0', 2500, now() - interval '2 days');
select pg_temp.move('d1', '0a', 'a1', 'c1', 'job', 7350, now() - interval '3 days');
select pg_temp.move('d2', '0a', 'a1', 'c1', 'correction', -1000, now() - interval '2 days');
select pg_temp.move('d3', '0a', 'a1', 'c2', 'job', 1600, now() - interval '1 hour');
select pg_temp.move('d4', '0a', 'a3', 'c3', 'job', 2000, now() - interval '2 days');
select pg_temp.move('db', '0b', 'b0', 'cb', 'job', 0, now() - interval '2 days');
select pg_temp.settle('51', '0a', 'a1', array['d1', 'd2', 'd3']);
select pg_temp.settle('52', '0a', 'a3', array['d4']);
select pg_temp.settle('5b', '0b', 'b0', array['db']);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- True when the statement answers not_found or is refused (42501): the API answers 404 for both.
create function pg_temp.not_found_or_refused(statement text) returns boolean language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return answer = '{"outcome": "not_found"}'::jsonb;
exception when others then
  return sqlstate = '42501';
end
$$;

-- Every ledger, settlement and job row of both businesses, as one fingerprint (as the database owner).
create function pg_temp.fingerprint() returns text language sql security definer as $$
  select md5(
    coalesce((select string_agg(e::text, '|' order by e.id) from ledger.entries e
               where e.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), '') ||
    coalesce((select string_agg(s::text, '|' order by s.id) from ledger.settlements s
               where s.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), '') ||
    coalesce((select string_agg(x::text, '|' order by x.id) from ledger.settlement_entries x
               where x.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), '') ||
    coalesce((select string_agg(j::text, '|' order by j.id) from jobs.jobs j
               where j.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), ''))
$$;

create temp table before_export as select pg_temp.fingerprint() as print;
grant select on before_export to jovi_api;

select ok(coalesce(has_function_privilege('jovi_api', to_regprocedure('analytics.settlement_export(uuid, uuid)'), 'execute')
                   and not has_function_privilege('authenticated', to_regprocedure('analytics.settlement_export(uuid, uuid)'), 'execute'), false),
  'analytics.settlement_export is granted to jovi_api only');

-- The owner.
select pg_temp.as_caller('a0');
select is(jsonb_array_length(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'jobs'), 2,
  'given a closed settlement of 3 moves on 2 jobs, when the owner exports it, then it has 2 jobs');
select is(
  (select array_agg(m ->> 'cents' order by o)
     from jsonb_array_elements(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'moves')
          with ordinality t(m, o)),
  array['1600', '-1000', '7350'],
  'and 3 moves, newest first');
select is(
  (select array_agg(j ->> 'job_type' order by o)
     from jsonb_array_elements(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'jobs')
          with ordinality t(j, o)),
  array['Rekey', 'Car lockout'],
  'its jobs come closed newest first, with their job type');
select is((analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) #> '{jobs,1}') - 'closed_at',
  jsonb_build_object('id', pg_temp.id('c1'), 'job_type', 'Car lockout', 'customer_name', 'Carla',
                     'amount_cents', 18375, 'tax_cents', 0, 'move_cents', 6350),
  'a job carries its customer, its amount and the sum of its settled moves');
select is(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'settlement',
  (select (ledger.settlement_view(pg_temp.id('0a'), pg_temp.id('51')) -> 'settlement')),
  'given a settlement, when exported, then settlement equals what getSettlement answers');
select is(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('52')) ->> 'outcome', 'ok',
  'the owner exports another tech''s settlement too');

-- A tech.
select pg_temp.as_caller('a1');
select is(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) ->> 'outcome', 'ok',
  'given a tech, when they export their own settlement, then they get it');
select is(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('52')),
  '{"outcome": "not_found"}'::jsonb,
  'given a tech, when they export another tech''s settlement, then not_found');
select is(
  (select array_agg(coalesce(j ->> 'customer_name', '-') order by o)
     from jsonb_array_elements(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'jobs')
          with ordinality t(j, o)),
  array['-', '-'],
  'Given a tech''s own settlement with a job closed a minute ago, when they export it, then its customer is empty and the amounts are there');
select is(
  (select array_agg(format('%s %s', j ->> 'amount_cents', j ->> 'move_cents') order by o)
     from jsonb_array_elements(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'jobs')
          with ordinality t(j, o)),
  array['4000 1600', '18375 6350'],
  'and the tech still gets the amounts of every job');
select pg_temp.as_caller('a0');
select is(
  (select array_agg(j ->> 'customer_name' order by o)
     from jsonb_array_elements(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51')) -> 'jobs')
          with ordinality t(j, o)),
  array['Carla', 'Carla'],
  'Given the owner exports the same settlement, then the customer names are there');
select pg_temp.as_caller('a1');

-- Other businesses.
select pg_temp.as_caller('a0');
select is(analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('5b')),
  '{"outcome": "not_found"}'::jsonb,
  'given a user of business A, when they export a settlement of business B with businessId of A, then not_found');
select ok(pg_temp.not_found_or_refused(format('select analytics.settlement_export(%L, %L)', pg_temp.id('0b'), pg_temp.id('5b'))),
  'given a user of business A, when they export with businessId of business B, then not_found');

select analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51'));
select analytics.settlement_export(pg_temp.id('0a'), pg_temp.id('51'));
reset role;
select is(pg_temp.fingerprint(), (select print from before_export),
  'given a settlement exported twice, when compared, then no ledger, settlement or job row changed (read-only)');

select * from finish();
rollback;
