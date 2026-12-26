-- B194 acceptance, database side: analytics.settle_ups (list) and analytics.settle_up (one), read
-- only, caller checked live. Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups
-- The API calls them as the role jovi_api with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

select has_function('analytics', 'settle_ups',
  array['uuid', 'uuid', 'timestamp with time zone', 'uuid', 'integer'],
  'analytics.settle_ups(business, tech, before_at, before_id, max_rows) exists');
select has_function('analytics', 'settle_up', array['uuid', 'uuid'],
  'analytics.settle_up(business, settlement) exists');

-- Olive owns Key Pro (New York); Ann and Dan are its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000073a0', '+15550007310', now()),
  ('00000000-0000-0000-0000-0000000073a1', '+15550007311', now()),
  ('00000000-0000-0000-0000-0000000073a3', '+15550007313', now()),
  ('00000000-0000-0000-0000-0000000073b0', '+15550007320', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000073a0', '+15550007310', 'Olive'),
  ('00000000-0000-0000-0000-0000000073a1', '+15550007311', 'Ann'),
  ('00000000-0000-0000-0000-0000000073a3', '+15550007313', 'Dan'),
  ('00000000-0000-0000-0000-0000000073b0', '+15550007320', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000730a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000730b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000073ad', '00000000-0000-0000-0000-00000000730a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000073ae', '00000000-0000-0000-0000-00000000730a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000073bd', '00000000-0000-0000-0000-00000000730b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.key = 'owner' and r.business_id::text like '00000000-0000-0000-0000-0000000073%'
  union all
  select '00000000-0000-0000-0000-00000000730a', '00000000-0000-0000-0000-0000000073ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000000730a', '00000000-0000-0000-0000-0000000073a0', '00000000-0000-0000-0000-0000000073ad'),
  ('00000000-0000-0000-0000-00000000730a', '00000000-0000-0000-0000-0000000073a1', '00000000-0000-0000-0000-0000000073ae'),
  ('00000000-0000-0000-0000-00000000730a', '00000000-0000-0000-0000-0000000073a3', '00000000-0000-0000-0000-0000000073ae'),
  ('00000000-0000-0000-0000-00000000730b', '00000000-0000-0000-0000-0000000073b0', '00000000-0000-0000-0000-0000000073bd');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000073e1', '00000000-0000-0000-0000-00000000730a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000073e2', '00000000-0000-0000-0000-00000000730a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000073e3', '00000000-0000-0000-0000-00000000730b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000073f1', '00000000-0000-0000-0000-00000000730a', '+15551117311', 'Carla', '1 Main St', 3),
  ('00000000-0000-0000-0000-0000000073f3', '00000000-0000-0000-0000-00000000730b', '+15553337311', 'Bea', null, 1);

create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000073' || n)::uuid
$$;

create function pg_temp.done(n text, business text, job_type text, customer text, tech text,
                             amount bigint, method text, closed timestamptz) returns void language plpgsql as $$
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  values (pg_temp.id(done.n), pg_temp.id(done.business), pg_temp.id(done.customer), pg_temp.id(done.job_type),
          '1 Main St', pg_temp.id(done.tech), '2026-08-01 12:00Z');
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = done.method, paid_to = 'business',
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

create function pg_temp.settle(n text, business text, tech text, moves text[], closed timestamptz) returns void
language sql as $$
  insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_by, closed_at)
  select pg_temp.id(settle.n), pg_temp.id(settle.business), pg_temp.id(settle.tech), sum(e.cents), count(*),
         pg_temp.id('a0'), settle.closed
    from ledger.entries e where e.id = any (select pg_temp.id(m) from unnest(settle.moves) m);
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select pg_temp.id(settle.business), pg_temp.id(settle.n), pg_temp.id(m) from unnest(settle.moves) m;
$$;

-- Ann's s1 (closed Dec 12) holds 3 moves on 2 jobs: c1 (Car lockout, $420.00 cash, Dec 12, $90
-- of parts she paid, $30 the business paid) with its job move and a correction, and c2 (Rekey,
-- $180.00 card, Dec 10). Dan's s2 closed later on Dec 12; Ann's s3 on Dec 5. Bob's sb in his business.
select pg_temp.done('c1', '0a', 'e1', 'f1', 'a1', 42000, 'cash', '2026-12-12 15:00Z');
select pg_temp.done('c2', '0a', 'e2', 'f1', 'a1', 18000, 'card', '2026-12-10 15:00Z');
select pg_temp.done('c3', '0a', 'e1', 'f1', 'a3', 5000, 'card', '2026-12-11 15:00Z');
select pg_temp.done('c4', '0a', 'e1', 'f1', 'a1', 3000, 'card', '2026-12-04 15:00Z');
select pg_temp.done('cb', '0b', 'e3', 'f3', 'b0', 2500, 'card', '2026-12-11 15:00Z');
insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by) values
  (pg_temp.id('0a'), pg_temp.id('c1'), 1, 'Cylinder', 1, 9000, 'tech'),
  (pg_temp.id('0a'), pg_temp.id('c1'), 2, 'Pins', 1, 3000, 'business');
select pg_temp.move('d1', '0a', 'a1', 'c2', 'job', 7200, '2026-12-07 15:30Z');
select pg_temp.move('d2', '0a', 'a1', 'c1', 'job', 16800, '2026-12-12 15:00Z');
select pg_temp.move('d3', '0a', 'a1', 'c1', 'correction', -1000, '2026-12-12 16:00Z');
select pg_temp.move('d4', '0a', 'a3', 'c3', 'job', 2000, '2026-12-11 15:00Z');
select pg_temp.move('d5', '0a', 'a1', 'c4', 'job', 1200, '2026-12-04 15:00Z');
select pg_temp.move('db', '0b', 'b0', 'cb', 'job', 0, '2026-12-11 15:00Z');
select pg_temp.settle('51', '0a', 'a1', array['d1', 'd2', 'd3'], '2026-12-12 20:00Z');
select pg_temp.settle('52', '0a', 'a3', array['d4'], '2026-12-12 22:00Z');
select pg_temp.settle('53', '0a', 'a1', array['d5'], '2026-12-05 20:00Z');
select pg_temp.settle('5b', '0b', 'b0', array['db'], '2026-12-12 20:00Z');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Every ledger, settlement, job and audit row of both businesses, as one fingerprint.
create function pg_temp.fingerprint() returns text language sql security definer as $$
  select md5(
    coalesce((select string_agg(e::text, '|' order by e.id) from ledger.entries e
               where e.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), '') ||
    coalesce((select string_agg(s::text, '|' order by s.id) from ledger.settlements s
               where s.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), '') ||
    coalesce((select string_agg(j::text, '|' order by j.id) from jobs.jobs j
               where j.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), '') ||
    coalesce((select count(*)::text from audit.log a
               where a.business_id in (pg_temp.id('0a'), pg_temp.id('0b'))), ''))
$$;

create temp table before_read as select pg_temp.fingerprint() as print;
grant select on before_read to jovi_api;
create temp table job_numbers as select j.id, j.number from jobs.jobs j;
grant select on job_numbers to jovi_api;

select ok(coalesce(has_function_privilege('jovi_api', to_regprocedure('analytics.settle_up(uuid, uuid)'), 'execute')
                   and not has_function_privilege('authenticated', to_regprocedure('analytics.settle_up(uuid, uuid)'), 'execute')
                   and has_function_privilege('jovi_api', to_regprocedure('analytics.settle_ups(uuid, uuid, timestamptz, uuid, integer)'), 'execute')
                   and not has_function_privilege('authenticated', to_regprocedure('analytics.settle_ups(uuid, uuid, timestamptz, uuid, integer)'), 'execute'), false),
  'analytics.settle_ups and analytics.settle_up are granted to jovi_api only');

-- The owner.
select pg_temp.as_caller('a0');
select is(
  (select array_agg(i ->> 'id' order by o)
     from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), null, null, null, 26) -> 'items')
          with ordinality t(i, o)),
  array[pg_temp.id('52')::text, pg_temp.id('51')::text, pg_temp.id('53')::text],
  'given settlements of Ann (Dec 12), Dan (Dec 12, later) and Ann (Dec 5), when the owner lists, then newest first');
select is(
  (select (i ->> 'jobs')::int || '/' || (i ->> 'entry_count') || '/' || (i ->> 'tech_name')
     from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), null, null, null, 26) -> 'items') i
    where i ->> 'id' = pg_temp.id('51')::text),
  '2/3/Ann',
  'given a settlement of 3 moves over 2 jobs, when listed, then jobs 2, entry_count 3 and the tech name');
select is(
  (select (i ->> 'first_move_at')::timestamptz
     from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), null, null, null, 26) -> 'items') i
    where i ->> 'id' = pg_temp.id('51')::text),
  '2026-12-07 15:30Z'::timestamptz,
  'given a settlement whose oldest move was written Dec 7, when listed, then first_move_at is that time');
select is(
  (select array_agg(i ->> 'tech_id' order by o)
     from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), pg_temp.id('a1'), null, null, 26) -> 'items')
          with ordinality t(i, o)),
  array[pg_temp.id('a1')::text, pg_temp.id('a1')::text],
  'given a techId, when the owner lists, then only that tech''s come back');
select is(analytics.settle_ups(pg_temp.id('0a'), pg_temp.id('a1'), null, null, 26) -> 'techs',
  jsonb_build_array(jsonb_build_object('tech_id', pg_temp.id('a1'), 'name', 'Ann'),
                    jsonb_build_object('tech_id', pg_temp.id('a3'), 'name', 'Dan')),
  'and techs still has every tech, by name');
select is(
  (select array_agg(i ->> 'id' order by o)
     from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), null, '2026-12-12 20:00Z', pg_temp.id('51'), 26) -> 'items')
          with ordinality t(i, o)),
  array[pg_temp.id('53')::text],
  'given a cursor at Ann''s Dec 12, when listed, then the page starts after it');
select throws_ok(
  format('select analytics.settle_ups(%L, null, %L, null, 26)', pg_temp.id('0a'), '2026-12-12 20:00Z'),
  '22023', null, 'given before_at without before_id, when listed, then invalid_parameter_value');
select throws_ok(
  format('select analytics.settle_ups(%L, null, null, %L, 26)', pg_temp.id('0a'), pg_temp.id('51')),
  '22023', null, 'given before_id without before_at, when listed, then invalid_parameter_value');
select is(jsonb_array_length(analytics.settle_ups(pg_temp.id('0a'), null, null, null, 2) -> 'items'), 2,
  'given max_rows 2, when listed, then 2 rows come');
select is(analytics.settle_up(pg_temp.id('0a'), pg_temp.id('51')) -> 'jobs',
  jsonb_build_array(
    jsonb_build_object('job_id', pg_temp.id('c1'), 'number', (select number from job_numbers where id = pg_temp.id('c1')),
                       'job_type', 'Car lockout', 'closed_at', '2026-12-12T15:00:00+00:00'::timestamptz,
                       'payment_method', 'cash', 'amount_cents', 42000, 'tax_cents', 0, 'status', 'done',
                       'parts_paid_cents', 9000, 'tech_share_cents', 16800),
    jsonb_build_object('job_id', pg_temp.id('c2'), 'number', (select number from job_numbers where id = pg_temp.id('c2')),
                       'job_type', 'Rekey', 'closed_at', '2026-12-10T15:00:00+00:00'::timestamptz,
                       'payment_method', 'card', 'amount_cents', 18000, 'tax_cents', 0, 'status', 'done',
                       'parts_paid_cents', 0, 'tech_share_cents', 7200)),
  'given a settlement over 2 jobs (one with a correction), when opened, then each job once, closed newest first, with its close values and tech-paid parts');
select is(
  (select jsonb_build_object('closed_by_name', a -> 'closed_by_name', 'time_zone', a -> 'time_zone',
                             'amount_cents', a #> '{settle_up,amount_cents}', 'tech_name', a #> '{settle_up,tech_name}')
     from (select analytics.settle_up(pg_temp.id('0a'), pg_temp.id('51')) a) x),
  jsonb_build_object('closed_by_name', 'Olive', 'time_zone', 'America/New_York',
                     'amount_cents', 23000, 'tech_name', 'Ann'),
  'given a settlement closed by Olive, when opened, then closed_by_name, time zone, amount and tech name');
select ok(analytics.settle_up(pg_temp.id('0a'), pg_temp.id('51'))::text !~* 'carla|main st|5551117311',
  'given any settle-up, when opened, then no customer name, phone or address');

-- A tech.
select pg_temp.as_caller('a1');
select is(
  (select array_agg(i ->> 'tech_id' order by o)
     from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), null, null, null, 26) -> 'items')
          with ordinality t(i, o)) ||
  (select array_agg(t ->> 'tech_id') from jsonb_array_elements(analytics.settle_ups(pg_temp.id('0a'), null, null, null, 26) -> 'techs') t),
  array[pg_temp.id('a1')::text, pg_temp.id('a1')::text, pg_temp.id('a1')::text],
  'given a tech, when they list with no techId, then only their own and techs has only them');
select is(analytics.settle_ups(pg_temp.id('0a'), pg_temp.id('a3'), null, null, 26),
  '{"outcome": "not_found"}'::jsonb,
  'given a tech, when they list with another tech''s techId, then not_found');
select is(analytics.settle_up(pg_temp.id('0a'), pg_temp.id('52')),
  '{"outcome": "not_found"}'::jsonb,
  'given a tech, when they open another tech''s settle-up, then not_found');
select is(analytics.settle_up(pg_temp.id('0a'), pg_temp.id('51')) ->> 'outcome', 'ok',
  'given a tech, when they open their own settle-up, then they get it');

-- Other businesses.
select pg_temp.as_caller('a0');
select is(analytics.settle_up(pg_temp.id('0a'), pg_temp.id('5b')),
  '{"outcome": "not_found"}'::jsonb,
  'given an owner of A, when they open a settlement of B with businessId of A, then not_found');
select is(analytics.settle_ups(pg_temp.id('0b'), null, null, null, 26) || analytics.settle_up(pg_temp.id('0b'), pg_temp.id('5b')),
  '{"outcome": "not_found"}'::jsonb,
  'given an owner of A, when they list or open with businessId of B, then not_found');

-- Everything above only read.
reset role;
select is(pg_temp.fingerprint(), (select print from before_read),
  'given settle-ups listed and opened, when compared, then no ledger, settlement, job or audit row changed');

-- The owner's balance.view_all removed live.
reset role;
delete from identity.role_permissions
 where role_id = pg_temp.id('ad') and permission_key = 'balance.view_all';
select pg_temp.as_caller('a0');
select is(analytics.settle_up(pg_temp.id('0a'), pg_temp.id('51')),
  '{"outcome": "not_found"}'::jsonb,
  'given an owner whose balance.view_all was removed after the token, when they open another tech''s settle-up, then not_found');


select * from finish();
rollback;
