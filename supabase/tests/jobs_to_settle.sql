-- B669 acceptance in the database: which jobs have open money, under whom, and who may read it.
-- Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle
-- Assumed: ledger.jobs_to_settle(business, per_group) answers {outcome: "not_found"} or
--   {outcome: "ok", counts: {all, techs, customers},
--    totals: {techs_owe_cents, you_owe_cents, customers_owe_cents (null without job.close)},
--    groups: [{kind: "customers"|"tech", tech_id, tech_name, total_cents, job_count, other_cents,
--      settled_at, jobs: [{job_id, job_number, job_type_name, customer_name, closed_at, cents,
--                          address, tech_id, tech_name, tech_percent, settled_at, both_open,
--                          invoice: null | {id, number, days}}]}]}
--   groups: customers first (oldest invoice first), then techs by the size of the balance; a tech's
--   jobs newest first. Without balance.view_all it raises 42501.
-- An entry without a job is not tested: ledger.entries refuses one today.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b669 ' || name)::uuid $$;

-- Business a: Olive (owner), Vera (only balance.view_all), Ann (tech), Dan (tech who left).
-- b: Bob's, where Dan has 60 jobs open on both sides. c: Olive, nothing open.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555669' || n, now()
    from (values ('olive', '0001'), ('vera', '0002'), ('ann', '0003'), ('dan', '0004'), ('bob', '0005')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555669' || n, initcap(p)
    from (values ('olive', '0001'), ('vera', '0002'), ('ann', '0003'), ('dan', '0004'), ('bob', '0005')) x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), b, 'America/New_York', 40 from unnest(array['a', 'b', 'c']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from unnest(array['a', 'b', 'c']) b
  union all select pg_temp.id('viewer'), pg_temp.id('a'), 'helper', 'Viewer'
  union all select pg_temp.id('tech'), pg_temp.id('a'), 'technician', 'Tech';
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key
    from identity.permissions, unnest(array['a', 'b', 'c']) b
  union all select pg_temp.id('a'), pg_temp.id('viewer'), 'balance.view_all'
  union all select pg_temp.id('a'), pg_temp.id('tech'), k from unnest(array['balance.view_own', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(r), active
    from (values ('a', 'olive', 'aowner', true), ('a', 'vera', 'viewer', true), ('a', 'ann', 'tech', true),
                 ('a', 'dan', 'tech', false), ('b', 'bob', 'bowner', true), ('c', 'olive', 'cowner', true))
         x(b, p, r, active);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['a', 'b', 'c']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551669001', 'Grace', '7 Cedar Ct', 1
    from unnest(array['a', 'b', 'c']) b;

set local session_replication_role = replica;

-- A job closed `days` ago (or canceled).
create function pg_temp.job(b text, tag text, tech text, days int, status text default 'done') returns void
language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         status, status_changed_at, tech_id, closed_at, closed_by, cancel_reason,
                         amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                         business_share_cents, number, duration_minutes)
  select pg_temp.id(b || tag), pg_temp.id(b), pg_temp.id(b || 'cust'), pg_temp.id(b || 'type'), '7 Cedar Ct',
         pg_temp.id('olive'), now() - interval '90 days', status, now(), pg_temp.id(tech),
         now() - make_interval(days => days), pg_temp.id('olive'),
         case when status = 'canceled' then 'Customer canceled' end,
         d.amount, d.method, d.paid_to, d.percent, d.share, d.amount,
         (select count(*) + 1001 from jobs.jobs), 30
    from (select 100 amount, 'cash' method, 'business' paid_to, 0 percent, 0 share where status = 'done'
          union all select null, null, null, null, null where status <> 'done') d
$$;
create function pg_temp.entry(b text, tag text, job text, tech text, cents bigint, kind text default 'job',
                              settled boolean default false) returns void language plpgsql as $$
begin
  insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents)
  values (pg_temp.id(tag), pg_temp.id(b), pg_temp.id(tech), pg_temp.id(b || job), kind, cents);
  if settled then
    insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_at)
    values (pg_temp.id('s' || tag), pg_temp.id(b), pg_temp.id(tech), cents, 1, '2026-12-18 22:00Z');
    insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    values (pg_temp.id(b), pg_temp.id('s' || tag), pg_temp.id(tag));
  end if;
end
$$;
create function pg_temp.invoice(b text, tag text, cents bigint, days int, status text default 'sent')
returns void language sql as $$
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  subtotal_cents, tax_cents, total_cents, created_by, sent_at, business_name,
                                  paid_at, paid_by, payment_method)
  values (pg_temp.id('i' || b || tag), pg_temp.id(b), pg_temp.id(b || tag),
          (select count(*) + 1001 from documents.invoices), 1, status, 0, cents, 0, cents, pg_temp.id('olive'),
          (((now() at time zone 'America/New_York')::date - days) + time '00:01') at time zone 'America/New_York',
          'Key Pro', case when status = 'paid' then now() end,
          case when status = 'paid' then pg_temp.id('olive') end, case when status = 'paid' then 'cash' end)
$$;

-- j1 open; j2 settled, invoice 14 days unpaid; j3 open with a correction; j4 open on both sides;
-- j5 done by the owner alone, with the entry its close writes; j6 canceled with an unpaid invoice; j7 Dan's; j8 paid invoice, settled.
select pg_temp.job('a', 'j1', 'ann', 6), pg_temp.job('a', 'j2', 'ann', 14), pg_temp.job('a', 'j3', 'ann', 4),
       pg_temp.job('a', 'j4', 'ann', 2), pg_temp.job('a', 'j5', 'olive', 2),
       pg_temp.job('a', 'j6', 'ann', 1, 'canceled'), pg_temp.job('a', 'j7', 'dan', 3),
       pg_temp.job('a', 'j8', 'ann', 8);
select pg_temp.entry('a', 'e1', 'j1', 'ann', 4000),
       pg_temp.entry('a', 'e2', 'j2', 'ann', -1000, 'job', true),
       pg_temp.entry('a', 'e3', 'j3', 'ann', 9000, 'job', true),
       pg_temp.entry('a', 'e4', 'j3', 'ann', 500, 'correction'),
       pg_temp.entry('a', 'e5', 'j3', 'ann', -200, 'correction'),
       pg_temp.entry('a', 'e6', 'j4', 'ann', -900), pg_temp.entry('a', 'e9', 'j5', 'olive', -6000),
       pg_temp.entry('a', 'e7', 'j7', 'dan', -700),
       pg_temp.entry('a', 'e8', 'j8', 'ann', 50, 'job', true);
select pg_temp.invoice('a', 'j2', 32000, 14), pg_temp.invoice('a', 'j4', 9500, 0),
       pg_temp.invoice('a', 'j6', 111, 1), pg_temp.invoice('a', 'j8', 222, 5, 'paid');
select pg_temp.job('b', 'n' || n, 'dan', n), pg_temp.entry('b', 'b' || n, 'n' || n, 'dan', 100),
       pg_temp.invoice('b', 'n' || n, 1000, n)
  from generate_series(1, 60) n;

set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

-- Null for a missing function, so each line fails alone in the red step.
create function pg_temp.asked(person text, b text) returns jsonb language plpgsql as $$
declare answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  begin
    answer := ledger.jobs_to_settle(pg_temp.id(b), 50);
  exception
    when undefined_function then answer := null;
    when insufficient_privilege then answer := '{"error": "42501"}';
  end;
  reset role;
  return answer;
end
$$;
create temp table read as
  select person || ' ' || b as who, pg_temp.asked(person, b) as answer
    from (values ('olive', 'a'), ('vera', 'a'), ('ann', 'a'), ('olive', 'b'), ('bob', 'b'), ('olive', 'c'))
         x(person, b);

create function pg_temp.answer(asker text) returns jsonb language sql as
  $$ select answer from read where who = asker $$;
create function pg_temp.grp(asker text, tech text) returns jsonb language sql as $$
  select g from read, jsonb_array_elements(answer -> 'groups') g
   where who = asker and (case when tech is null then g ->> 'kind' = 'customers'
                             else g ->> 'tech_id' = pg_temp.id(tech)::text end)
$$;
-- The jobs of a group as [tag, cents], in their order.
create function pg_temp.jobs(asker text, tech text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_array(t.tag, j -> 'cents') order by n)
    from jsonb_array_elements(pg_temp.grp(asker, tech) -> 'jobs') with ordinality x(j, n)
    join unnest(array['j1', 'j2', 'j3', 'j4', 'j5', 'j6', 'j7', 'j8']) t(tag)
      on pg_temp.id('a' || t.tag)::text = j ->> 'job_id'
$$;

select is(pg_temp.jobs('olive a', 'ann'), '[["j4", -900], ["j3", 300], ["j1", 4000]]'::jsonb,
  'Given a done job with entries after the tech''s last settle-up, when the list opens, then it is under that tech with its amount, newest first');
select is((pg_temp.jobs('olive a', 'ann') -> 1), '["j3", 300]'::jsonb,
  'Given a corrected job, when it shows, then its amount is the sum of its open entries');
select is(pg_temp.jobs('olive a', null), '[["j2", 32000], ["j4", 9500]]'::jsonb,
  'Given that tech is settled up, then a job with an unpaid invoice stays under Customers, the oldest first');
select is(
  (select jsonb_agg(j -> 'invoice' -> 'days') from jsonb_array_elements(pg_temp.grp('olive a', null) -> 'jobs') j),
  '[14, 0]'::jsonb,
  'Given an unpaid invoice sent today or before, then its age is in business days');
select is(pg_temp.answer('olive a') -> 'counts', '{"all": 5, "techs": 4, "customers": 2}'::jsonb,
  'Given a job open with both the tech and the customer, when it is counted, then All counts it once and each side once');
select is(
  jsonb_build_array(pg_temp.grp('olive a', 'ann') -> 'total_cents',
                    pg_temp.grp('olive a', 'ann') -> 'job_count', pg_temp.grp('olive a', 'ann') -> 'other_cents'),
  '[3400, 3, 0]'::jsonb,
  'Given a tech group, when it is summed, then the lines add up to its title');
select is(pg_temp.grp('olive a', 'dan') -> 'total_cents', '-700'::jsonb,
  'Given a person who left with an open balance, when the list opens, then they are in it');
select is(
  (select jsonb_agg(coalesce(g ->> 'tech_name', g ->> 'kind') order by n)
     from jsonb_array_elements(pg_temp.answer('olive a') -> 'groups') with ordinality x(g, n)),
  '["customers", "Ann", "Dan"]'::jsonb,
  'Given a canceled job, or a job the owner did alone, when the list opens, then customers come first, then techs by the size of the balance, and no group for the owner');
select ok(
  pg_temp.answer('olive a') -> 'groups' is not null
  and not jsonb_path_exists(pg_temp.answer('olive a'), '$.groups[*].jobs[*] ? (@.job_id == $a || @.job_id == $b)',
        jsonb_build_object('a', pg_temp.id('aj5'), 'b', pg_temp.id('aj6'))),
  'Given a canceled job, or a job the owner did alone and was paid for, when the list opens, then it is not in it');
select is(pg_temp.answer('olive a') -> 'totals',
  '{"techs_owe_cents": 700, "you_owe_cents": 3400, "customers_owe_cents": 41500}'::jsonb,
  'Given open money on every side, then the totals are what techs owe, what you owe and what customers owe');
select is(pg_temp.answer('olive c'),
  '{"outcome": "ok", "counts": {"all": 0, "techs": 0, "customers": 0}, "totals": {"techs_owe_cents": 0, "you_owe_cents": 0, "customers_owe_cents": 0}, "groups": []}'::jsonb,
  'Given no open money, when the list opens, then it says "All settled"');
select is(pg_temp.answer('ann a'), '{"error": "42501"}'::jsonb,
  'Given a caller without `balance.view_all`, then the database refuses');
select is(
  jsonb_build_array(pg_temp.answer('vera a') -> 'counts', pg_temp.answer('vera a') -> 'totals' -> 'customers_owe_cents',
                    pg_temp.grp('vera a', null) is null, pg_temp.grp('vera a', 'ann') -> 'total_cents'),
  '[{"all": 4, "techs": 4, "customers": 0}, null, true, 3400]'::jsonb,
  'Given a caller without `job.close`, then that group is left out');
-- The lines of the approved pictures (design/v4/job-by-link, web-6): the tech, what they keep,
-- "Settled Dec 18" or "Not settled", and "Customer owes you too".
create function pg_temp.line(asker text, tech text, job text) returns jsonb language sql as $$
  select j from jsonb_array_elements(pg_temp.grp(asker, tech) -> 'jobs') j
   where j ->> 'job_id' = pg_temp.id('a' || job)::text
$$;
select is(
  (select jsonb_agg(jsonb_build_array(l -> 'tech_name', (l ->> 'settled_at')::timestamptz = '2026-12-18 22:00Z', l -> 'both_open') order by n)
     from jsonb_array_elements(pg_temp.grp('olive a', null) -> 'jobs') with ordinality x(l, n)),
  '[["Ann", true, false], ["Ann", null, true]]'::jsonb,
  'Given a customer line, then it says its tech, and when that tech was settled up for it or that they are not yet');
select is(
  jsonb_build_array(pg_temp.line('olive a', 'ann', 'j4') -> 'both_open', pg_temp.line('olive a', 'ann', 'j3') -> 'both_open',
                    pg_temp.line('olive a', 'ann', 'j3') -> 'settled_at', pg_temp.line('olive a', 'ann', 'j3') -> 'tech_percent'),
  '[true, false, null, 0]'::jsonb,
  'Given a tech line, then it says if the customer owes too and what the tech keeps, and is not settled while an entry is open');
select is(
  jsonb_build_array(pg_temp.line('olive a', 'ann', 'j4') -> 'customer_name', pg_temp.line('olive a', 'ann', 'j4') -> 'address'),
  '["Grace", "7 Cedar Ct"]'::jsonb,
  'Given a caller with `customer.view`, then a line has the customer''s name and address');
select is(
  jsonb_build_array(pg_temp.line('vera a', 'ann', 'j4') -> 'customer_name', pg_temp.line('vera a', 'ann', 'j4') -> 'address',
                    pg_temp.line('vera a', 'ann', 'j4') -> 'tech_percent', pg_temp.line('vera a', 'ann', 'j4') -> 'both_open'),
  '[null, null, null, false]'::jsonb,
  'Given a caller without `customer.view`, `job.view_all` or `job.close`, then no name, address, percent or word of an unpaid invoice');
select is(pg_temp.answer('olive b'), '{"outcome": "not_found"}'::jsonb,
  'Given another business, when it asks, then not found');
select is(
  (select jsonb_agg(jsonb_build_array(g -> 'job_count', jsonb_array_length(g -> 'jobs')))
     from jsonb_array_elements(pg_temp.answer('bob b') -> 'groups') g),
  '[[60, 50], [60, 50]]'::jsonb,
  'Given more than 50 open jobs, when the list opens, then each group has at most 50 jobs and the full count');
select is(
  (select array_agg(r order by r) from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
    where has_function_privilege(r, to_regprocedure('ledger.jobs_to_settle(uuid, integer)'), 'execute')),
  array['jovi_api'],
  'Given `ledger.jobs_to_settle`, then only `jovi_api` may run it');
select is(
  (select array_agg(format('%s %s %s', p.prosecdef, p.provolatile, p.proconfig)) from pg_proc p
    where p.pronamespace = 'ledger'::regnamespace and p.proname = 'jobs_to_settle'),
  array['t s {"search_path=\"\"",jit=off}'],
  '`ledger.jobs_to_settle` is one definer function that only reads, in one snapshot, with an empty search path and no JIT (it cost over a second)');

select * from finish();
rollback;
