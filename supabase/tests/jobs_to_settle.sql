-- B669 acceptance in the database: which jobs have open money, under whom, and who may read it.
-- Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle
-- Assumed: ledger.jobs_to_settle(business, per_group) answers {outcome: "not_found"} or
--   {outcome: "ok", counts: {all, techs, customers},
--    totals: {techs_owe_cents, you_owe_cents, customers_owe_cents (null without job.close)},
--    groups: [{kind: "customers"|"tech", tech_id, tech_name, total_cents, job_count,
--      settled_at, jobs: [{job_id, job_number, job_type_name, customer_name, closed_at, cents,
--                          address, tech_id, tech_name, tech_percent, settled_at, both_open,
--                          invoice: null | {id, number, days}}]}]}
--   groups: customers first (oldest invoice first), then techs by the size of the balance; a tech's
--   jobs newest first. Without balance.view_all it raises 42501.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b669 ' || name)::uuid $$;

-- Business a: Olive (owner), Vera (only balance.view_all), Ann (tech), Dan (tech who left).
-- Nocust, Noall and Noclose hold every right but one: customer.view, job.view_all, job.close.
-- b: Bob's, where Dan has 60 jobs open on both sides. c: Olive, nothing open.
-- d: Olive's, with money open with herself, as from a job closed before owners had no split.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555669' || n, now()
    from (values ('olive', '0001'), ('vera', '0002'), ('ann', '0003'), ('dan', '0004'), ('bob', '0005'),
                 ('nocust', '0006'), ('noall', '0007'), ('noclose', '0008')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555669' || n, initcap(p)
    from (values ('olive', '0001'), ('vera', '0002'), ('ann', '0003'), ('dan', '0004'), ('bob', '0005'),
                 ('nocust', '0006'), ('noall', '0007'), ('noclose', '0008')) x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), b, 'America/New_York', 40 from unnest(array['a', 'b', 'c', 'd']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from unnest(array['a', 'b', 'c', 'd']) b
  union all select pg_temp.id('viewer'), pg_temp.id('a'), 'helper', 'Viewer'
  union all select pg_temp.id('tech'), pg_temp.id('a'), 'technician', 'Tech'
  union all select pg_temp.id(r), pg_temp.id('a'), r, r from unnest(array['nocust', 'noall', 'noclose']) r;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key
    from identity.permissions, unnest(array['a', 'b', 'c', 'd']) b
  union all select pg_temp.id('a'), pg_temp.id(r), p.key
    from identity.permissions p
    join (values ('nocust', 'customer.view'), ('noall', 'job.view_all'), ('noclose', 'job.close')) x(r, lacks)
      on p.key <> x.lacks
  union all select pg_temp.id('a'), pg_temp.id('viewer'), 'balance.view_all'
  union all select pg_temp.id('a'), pg_temp.id('tech'), k from unnest(array['balance.view_own', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(r), active
    from (values ('a', 'olive', 'aowner', true), ('a', 'vera', 'viewer', true), ('a', 'ann', 'tech', true),
                 ('a', 'dan', 'tech', false), ('b', 'bob', 'bowner', true), ('c', 'olive', 'cowner', true),
                 ('d', 'olive', 'downer', true), ('a', 'nocust', 'nocust', true),
                 ('a', 'noall', 'noall', true), ('a', 'noclose', 'noclose', true))
         x(b, p, r, active);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['a', 'b', 'c', 'd']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551669001', 'Grace', '7 Cedar Ct', 1
    from unnest(array['a', 'b', 'c', 'd']) b;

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
-- j5 done by the owner alone, whose close moves 0; j6 canceled with an unpaid invoice; j7 Dan's; j8 paid invoice, settled.
select pg_temp.job('a', 'j1', 'ann', 6), pg_temp.job('a', 'j2', 'ann', 14), pg_temp.job('a', 'j3', 'ann', 4),
       pg_temp.job('a', 'j4', 'ann', 2), pg_temp.job('a', 'j5', 'olive', 2),
       pg_temp.job('a', 'j6', 'ann', 1, 'canceled'), pg_temp.job('a', 'j7', 'dan', 3),
       pg_temp.job('a', 'j8', 'ann', 8);
select pg_temp.entry('a', 'e1', 'j1', 'ann', 4000),
       pg_temp.entry('a', 'e2', 'j2', 'ann', -1000, 'job', true),
       pg_temp.entry('a', 'e3', 'j3', 'ann', 9000, 'job', true),
       pg_temp.entry('a', 'e4', 'j3', 'ann', 500, 'correction'),
       pg_temp.entry('a', 'e5', 'j3', 'ann', -200, 'correction'),
       pg_temp.entry('a', 'e6', 'j4', 'ann', -900), pg_temp.entry('a', 'e9', 'j5', 'olive', 0),
       pg_temp.entry('a', 'e7', 'j7', 'dan', -700),
       pg_temp.entry('a', 'e8', 'j8', 'ann', 50, 'job', true);
select pg_temp.invoice('a', 'j2', 32000, 14), pg_temp.invoice('a', 'j4', 9500, 0),
       pg_temp.invoice('a', 'j6', 111, 1), pg_temp.invoice('a', 'j8', 222, 5, 'paid');
select pg_temp.job('b', 'n' || n, 'dan', n), pg_temp.entry('b', 'b' || n, 'n' || n, 'dan', 100),
       pg_temp.invoice('b', 'n' || n, 1000, n)
  from generate_series(1, 60) n;

-- c: the owner's zero job. d: d1 has an old split, d2 sums to zero, d3 moved 0 and was in a settle-up.
select pg_temp.job('c', 'z1', 'olive', 1), pg_temp.entry('c', 'ez1', 'z1', 'olive', 500),
       pg_temp.entry('c', 'ez2', 'z1', 'olive', -500, 'correction');
select pg_temp.job('d', 'd1', 'olive', 3), pg_temp.job('d', 'd2', 'olive', 2), pg_temp.job('d', 'd3', 'olive', 1);
select pg_temp.entry('d', 'ed1', 'd1', 'olive', -6000), pg_temp.entry('d', 'ed2', 'd2', 'olive', 700),
       pg_temp.entry('d', 'ed3', 'd2', 'olive', -700, 'correction'),
       pg_temp.entry('d', 'ed4', 'd3', 'olive', 0, 'job', true);
select pg_temp.invoice('d', 'd1', 1000, 1), pg_temp.invoice('d', 'd3', 500, 0);
update jobs.jobs set tech_percent = 35 where id = pg_temp.id('dd1');

-- B783 (agent-os/specs/2026-12-26-2240-unpaid-invoice-tax), in businesses of its own.
-- e: a $100 job with 8% tax, open with Ann, its invoice sent with 5%. f: invoices without a rate, resent.
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), b, 'America/New_York', 40 from unnest(array['e', 'f']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || 'owner'), pg_temp.id(b), 'owner', 'Owner' from unnest(array['e', 'f']) b
  union all select pg_temp.id('e' || r), pg_temp.id('e'), r, r from unnest(array['noall', 'noclose']) r;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key
    from identity.permissions, unnest(array['e', 'f']) b
  union all select pg_temp.id('e'), pg_temp.id('e' || r), p.key
    from identity.permissions p
    join (values ('noall', 'job.view_all'), ('noclose', 'job.close')) x(r, lacks) on p.key <> x.lacks;
insert into identity.memberships (business_id, user_id, role_id, active)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(r), true
    from (values ('e', 'olive', 'eowner'), ('e', 'noall', 'enoall'), ('e', 'noclose', 'enoclose'),
                 ('f', 'olive', 'fowner')) x(b, p, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['e', 'f']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.id(b || 'cust'), pg_temp.id(b), '+15551669001', 'Grace', '7 Cedar Ct', 1
    from unnest(array['e', 'f']) b;

create function pg_temp.taxed(b text, tag text) returns void language sql as $$
  update jobs.jobs set amount_cents = 10000, business_share_cents = 10000, tax_basis_points = 800, tax_cents = 800
   where id = pg_temp.id(b || tag)
$$;
-- A version of a job's invoice for $100, sent `days` ago; a draft has no send.
create function pg_temp.rated(b text, tag text, number int, version int, rate int, status text, days int)
returns void language sql as $$
  insert into documents.invoices (id, business_id, job_id, number, version, previous_version_id, status,
                                  tax_basis_points, subtotal_cents, tax_cents, total_cents, created_by,
                                  sent_at, business_name)
  select pg_temp.id('i' || b || tag || version), pg_temp.id(b), pg_temp.id(b || tag), number, version,
         case when version > 1 then pg_temp.id('i' || b || tag || (version - 1)) end, status, rate,
         10000, rate, 10000 + rate, pg_temp.id('olive'),
         case when status <> 'draft' then
           (((now() at time zone 'America/New_York')::date - days) + time '00:01') at time zone 'America/New_York' end,
         case when status <> 'draft' then 'Key Pro' end
$$;

select pg_temp.job('e', 't1', 'ann', 3), pg_temp.taxed('e', 't1'),
       pg_temp.entry('e', 'et1', 't1', 'ann', -10800), pg_temp.rated('e', 't1', 5001, 1, 500, 'sent', 2);
select pg_temp.job('f', 'u1', 'ann', 3), pg_temp.taxed('f', 'u1'), pg_temp.rated('f', 'u1', 5002, 1, 0, 'sent', 1);
select pg_temp.job('f', 'u2', 'ann', 3), pg_temp.taxed('f', 'u2'),
       pg_temp.rated('f', 'u2', 5003, 1, 800, 'replaced', 5),
       pg_temp.rated('f', 'u2', 5003, 2, 500, 'sent', 2),
       pg_temp.rated('f', 'u2', 5003, 3, 900, 'draft', 0);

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
    from (values ('olive', 'a'), ('vera', 'a'), ('ann', 'a'), ('olive', 'b'), ('bob', 'b'), ('olive', 'c'),
                 ('olive', 'd'), ('nocust', 'a'), ('noall', 'a'), ('noclose', 'a')) x(person, b);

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
                    pg_temp.grp('olive a', 'ann') -> 'job_count'),
  '[3400, 3]'::jsonb,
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
  'Given no open money but an owner''s job that sums to 0, when the list opens, then it says "All settled"');
-- An owner's open balance: listBalances shows it and a settle-up can close it.
select is(
  (select jsonb_agg(jsonb_build_array(g ->> 'kind', g -> 'tech_name', g -> 'total_cents', g -> 'job_count',
                                      jsonb_array_length(g -> 'jobs')) order by n)
     from jsonb_array_elements(pg_temp.answer('olive d') -> 'groups') with ordinality x(g, n)),
  '[["customers", null, 1500, 2, 2], ["tech", "Olive", -6000, 1, 1]]'::jsonb,
  'Given an owner with an open balance that is not 0, when the list opens, then they have a group, without their jobs that sum to 0');
select is(
  jsonb_build_array(pg_temp.answer('olive d') -> 'counts', pg_temp.answer('olive d') -> 'totals' -> 'techs_owe_cents',
    (select jsonb_agg(jsonb_build_array(j ->> 'job_id' = pg_temp.id('dd1')::text, j -> 'tech_percent', j -> 'both_open',
                                        j -> 'settled_at') order by n, m)
       from jsonb_array_elements(pg_temp.answer('olive d') -> 'groups') with ordinality x(g, n),
            jsonb_array_elements(g -> 'jobs') with ordinality y(j, m))),
  '[{"all": 2, "techs": 1, "customers": 2}, 6000, [[true, 35, true, null], [false, null, false, null], [true, 35, true, null]]]'::jsonb,
  'Given an owner''s job with an old split, then it counts as any open job and says what they kept; one without a split has no percent and is never settled');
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
-- One right missing each, so a check on the wrong right fails.
create function pg_temp.sees(asker text) returns jsonb language sql as $$
  select jsonb_build_array(l -> 'customer_name', l -> 'address', l -> 'tech_percent', l -> 'both_open',
                           pg_temp.grp(asker, null) -> 'job_count',
                           pg_temp.answer(asker) -> 'totals' -> 'customers_owe_cents')
    from pg_temp.line(asker, 'ann', 'j4') l
$$;
select is(pg_temp.sees('nocust a'), '[null, null, 0, true, 2, 41500]'::jsonb,
  'Given a caller who lacks only `customer.view`, then only the name and address are hidden');
select is(pg_temp.sees('noall a'), '["Grace", "7 Cedar Ct", null, true, 2, 41500]'::jsonb,
  'Given a caller who lacks only `job.view_all`, then only the percent is hidden');
select is(pg_temp.sees('noclose a'), '["Grace", "7 Cedar Ct", 0, false, null, null]'::jsonb,
  'Given a caller who lacks only `job.close`, then only the unpaid invoices are hidden');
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
  array['t s {"search_path=\"\"",jit=off,plan_cache_mode=force_custom_plan}'],
  '`ledger.jobs_to_settle` is one definer function that only reads, in one snapshot, with an empty search path, no JIT (it cost over a second) and a plan made for each call');

-- B783: an unpaid invoice says its own tax.
insert into read
  select person || ' ' || b, pg_temp.asked(person, b)
    from (values ('olive', 'e'), ('olive', 'f'), ('noall', 'e'), ('noclose', 'e'), ('bob', 'e')) x(person, b);
-- The line of a job in business `b`, under the customers (tech null) or under a tech.
create function pg_temp.row_of(asker text, tech text, b text, tag text) returns jsonb language sql as $$
  select j from jsonb_array_elements(pg_temp.grp(asker, tech) -> 'jobs') j
   where j ->> 'job_id' = pg_temp.id(b || tag)::text
$$;
create function pg_temp.invoice_of(tag text, version int, number int, days int, tax jsonb) returns jsonb
language sql as $$
  select jsonb_build_object('id', pg_temp.id('i' || tag || version), 'number', number, 'days', days,
                            'tax_cents', tax)
$$;

select is(
  jsonb_build_array(pg_temp.row_of('olive e', null, 'e', 't1') -> 'invoice',
                    pg_temp.row_of('olive e', null, 'e', 't1') -> 'tax_cents',
                    pg_temp.row_of('olive e', null, 'e', 't1') -> 'cents',
                    pg_temp.answer('olive e') -> 'totals' -> 'customers_owe_cents'),
  jsonb_build_array(pg_temp.invoice_of('et1', 1, 5001, 2, '500'), 800, 10500, 10500),
  'D1. Given a job with 8% tax whose unpaid invoice has 5%, when the jobs to settle are read, then the invoice has its own tax, the job keeps its own, and the amount and the customers'' total are the invoice''s total');
select is(pg_temp.row_of('olive f', null, 'f', 'u1') -> 'invoice' -> 'tax_cents', '0'::jsonb,
  'D2. Given an unpaid invoice without a rate on a taxed job, then the invoice''s tax is 0');
select is(pg_temp.row_of('olive f', null, 'f', 'u2') -> 'invoice' -> 'tax_cents', '500'::jsonb,
  'D3. Given a sent version, a newer sent version with another rate and a draft after it, then the tax is the newest sent version''s');
select is(
  jsonb_build_array(pg_temp.row_of('noall e', null, 'e', 't1') -> 'invoice',
                    pg_temp.row_of('noall e', null, 'e', 't1') -> 'cents'),
  jsonb_build_array(pg_temp.invoice_of('et1', 1, 5001, 2, 'null'), 10500),
  'P1. Given a caller without `job.view_all`, when they read the jobs to settle, then the invoice''s tax is null and its number, days and amount are as before');
-- The owner's read beside it shows there is a tax to hide.
select is(
  jsonb_build_array(
    jsonb_path_query_array(pg_temp.answer('olive e'), '$.groups[*].jobs[*].invoice.tax_cents'),
    pg_temp.grp('noclose e', null) is null,
    pg_temp.row_of('noclose e', 'ann', 'e', 't1') -> 'invoice',
    jsonb_path_exists(pg_temp.answer('noclose e'), '$.groups[*].jobs[*].invoice.tax_cents')),
  '[[500], true, null, false]'::jsonb,
  'P2. Given a caller without `job.close`, when they read the jobs to settle, then there is no invoice and no invoice tax, also on a job open with its tech');
-- Bob's own invoices have no rate, so any other tax in his list would be A's.
select is(
  jsonb_build_array(
    pg_temp.answer('bob e'),
    (select jsonb_agg(distinct t) from jsonb_path_query(pg_temp.answer('bob b'), '$.groups[*].jobs[*] ? (@.invoice != null)') j,
       lateral (select j -> 'invoice' -> 'tax_cents' as t) x)),
  '[{"outcome": "not_found"}, [0]]'::jsonb,
  'P3. Given the owner of business B, when they ask for A''s jobs to settle, then the answer is not found, and their own list has no invoice tax of A');

select * from finish();
rollback;
