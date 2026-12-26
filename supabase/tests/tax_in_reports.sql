-- B721 acceptance (Database, R1 to R11 and R25): the tax in the lists, the settle-ups, the evening
-- summary, the closed notice, the month and the forecast.
-- Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md
-- Assumed: a job answers `tax_cents` next to `amount_cents` (search items and totals, settle-up and export
--   lines, jobs to settle, notices); jobs.booked_in rows and each `booked` item have `tax_basis_points` and
--   `tech_shares_tax`; jobs.tax_in(business, from_at, to_at) answers cents and the owner's page says
--   `tax_to_hand_over_cents`, null for one tech.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b721 ' || name)::uuid $$;

-- a: the lists. m: the months, splits the tax like the price. b: Bob's, keeps it.
-- Olive owns a and m. Ann and Dan are techs. Hal sees every job and no money; Vic money and not every job.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555721000' || n, now()
    from unnest(array['olive', 'ann', 'dan', 'hal', 'vic', 'bob']) with ordinality x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555721000' || n, initcap(p)
    from unnest(array['olive', 'ann', 'dan', 'hal', 'vic', 'bob']) with ordinality x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent, tech_shares_tax)
  select pg_temp.id(b), b, 'America/New_York', 40, b = 'm' from unnest(array['a', 'm', 'b']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || k), pg_temp.id(b), k, k
    from (values ('a', 'owner'), ('m', 'owner'), ('b', 'owner'), ('a', 'technician'), ('m', 'technician'),
                 ('a', 'dispatcher'), ('a', 'helper')) x(b, k);
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key from identity.permissions, unnest(array['a', 'm', 'b']) b
  union all
  select pg_temp.id(b), pg_temp.id(b || 'technician'), k
    from unnest(array['a', 'm']) b, unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all select pg_temp.id('a'), pg_temp.id('adispatcher'), 'job.view_all'
  union all select pg_temp.id('a'), pg_temp.id('ahelper'), 'balance.view_all';
insert into identity.memberships (business_id, user_id, role_id, tech_percent)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(b || r), percent
    from (values ('a', 'olive', 'owner', null), ('m', 'olive', 'owner', null), ('b', 'bob', 'owner', null),
                 ('a', 'ann', 'technician', 40), ('a', 'dan', 'technician', 40), ('m', 'ann', 'technician', 40),
                 ('a', 'hal', 'dispatcher', null), ('a', 'vic', 'helper', null)) x(b, p, r, percent);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || 'type'), pg_temp.id(b), 'rekey', 'Rekey', 'key', 30 from unnest(array['a', 'm', 'b']) b;
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  select pg_temp.id(b || c), pg_temp.id(b), '+155511721' || (10 + row_number() over ()), 'Grace',
         'grace@example.com', '7 Cedar Ct', 1
    from unnest(array['a', 'm', 'b']) b, unnest(array['list', 'day', 'open']) c;

set local session_replication_role = replica;

-- A job as it stands. Done: paid to the tech, 40%, the business keeps the tax.
create function pg_temp.job(b text, tag text, customer text, tech text, at timestamptz, cents int, rate int,
                            status text default 'done', method text default 'cash') returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, scheduled_at,
                         status, status_changed_at, tech_id, number, duration_minutes, quoted_price_cents,
                         tax_basis_points, closed_at, closed_by, cancel_reason, amount_cents, tax_cents,
                         tech_shares_tax, payment_method, paid_to, tech_percent, tech_share_cents,
                         business_share_cents)
  select pg_temp.id(b || tag), pg_temp.id(b), pg_temp.id(b || customer), pg_temp.id(b || 'type'), '7 Cedar Ct',
         pg_temp.id('olive'), at - interval '1 day', at, status, at, pg_temp.id(tech),
         (select count(*) + 1001 from jobs.jobs), 30, cents, rate,
         case when is_closed then at end, case when is_closed then pg_temp.id(tech) end,
         case when status = 'canceled' then 'Customer canceled' end,
         case when is_done then cents end, case when is_done then (cents * rate + 5000) / 10000 end,
         case when is_done and rate is not null then false end,
         case when is_done then method end, case when is_done then 'tech' end, case when is_done then 40 end,
         case when is_done then cents * 40 / 100 end, case when is_done then cents - cents * 40 / 100 end
    from (select status = 'done' as is_done, status in ('done', 'canceled') as is_closed) s
$$;
create function pg_temp.entry(tag text, job text, tech text, cents bigint, kind text default 'job',
                              settlement text default null) returns void language plpgsql as $$
begin
  insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents)
  values (pg_temp.id(tag), pg_temp.id('a'), pg_temp.id(tech), pg_temp.id('a' || job), kind, cents);
  if settlement is not null then
    insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_at, closed_by)
    values (pg_temp.id(settlement), pg_temp.id('a'), pg_temp.id(tech), cents, 1, now(), pg_temp.id('olive'));
    insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
    values (pg_temp.id('a'), pg_temp.id(settlement), pg_temp.id(tag));
  end if;
end
$$;

-- a, the list: "old" was closed with no rate, as every job before B718.
select pg_temp.job('a', 'taxed', 'list', 'ann', now() - interval '1 hour', 10000, 800),
       pg_temp.job('a', 'old', 'list', 'ann', now() - interval '2 hours', 5000, null),
       pg_temp.job('a', 'dans', 'list', 'dan', now() - interval '3 hours', 20000, 1000),
       pg_temp.job('a', 'waits', 'list', 'ann', now() + interval '1 hour', 10000, 800, 'accepted'),
       pg_temp.job('a', 'gone', 'list', 'ann', now() - interval '4 hours', 10000, 800, 'canceled');
-- a, one day: November 10. 8.25% of $30 is 247.5 cents, half a cent up.
select pg_temp.job('a', 'cash', 'day', 'ann', '2026-11-10 15:00Z', 10000, 800),
       pg_temp.job('a', 'plain', 'day', 'ann', '2026-11-10 16:00Z', 5000, null),
       pg_temp.job('a', 'card', 'day', 'ann', '2026-11-10 17:00Z', 3000, 825, 'done', 'card');
-- a, the ledger: "loose" is not settled, "fixed" has only a correction open.
select pg_temp.job('a', 'loose', 'open', 'ann', now() - interval '3 days', 10000, 800),
       pg_temp.job('a', 'fixed', 'open', 'ann', now() - interval '4 days', 10000, 800);
select pg_temp.entry('e1', 'taxed', 'ann', -6800, 'job', 'anns'),
       pg_temp.entry('e2', 'dans', 'dan', -14000, 'job', 'dans'),
       pg_temp.entry('e3', 'loose', 'ann', -6800),
       pg_temp.entry('e4', 'fixed', 'ann', -6700, 'job', 'first'),
       pg_temp.entry('e5', 'fixed', 'ann', -100, 'correction'),
       pg_temp.entry('e6', 'gone', 'ann', 500, 'job', 'canceled');
insert into messaging.notifications (business_id, user_id, category, job_id)
  select pg_temp.id('a'), pg_temp.id(p), 'job_closed', pg_temp.id('acash') from unnest(array['olive', 'hal']) p;
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                subtotal_cents, tax_cents, total_cents, created_by, sent_at, business_name)
  values (pg_temp.id('invoice'), pg_temp.id('a'), pg_temp.id('acash'), 1001, 1, 'sent', 800, 10000, 800, 10800,
          pg_temp.id('olive'), '2026-11-10 15:30Z', 'a');

-- m: November runs from 04:00Z on the 1st to 05:00Z on December 1 in New York.
select pg_temp.job('m', 'first', 'list', 'ann', '2026-11-01 04:30Z', 10000, 800),
       pg_temp.job('m', 'last', 'list', 'ann', '2026-12-01 04:30Z', 20000, 1000),
       pg_temp.job('m', 'notax', 'list', 'ann', '2026-11-12 15:00Z', 7000, null),
       pg_temp.job('m', 'october', 'list', 'ann', '2026-11-01 03:30Z', 30000, 1000),
       pg_temp.job('m', 'december', 'list', 'ann', '2026-12-01 05:30Z', 40000, 1000),
       pg_temp.job('m', 'gone', 'list', 'ann', '2026-11-12 15:00Z', 10000, 800, 'canceled'),
       pg_temp.job('m', 'deleted', 'list', 'ann', '2026-11-12 15:00Z', 50000, 1000),
       pg_temp.job('b', 'bobs', 'list', 'bob', '2026-11-12 15:00Z', 60000, 1000);
update jobs.jobs set deleted_at = now() where id = pg_temp.id('mdeleted');
insert into jobs.job_events (id, business_id, job_id, from_status, to_status, user_id, occurred_at)
  values (gen_random_uuid(), pg_temp.id('m'), pg_temp.id('mlast'), 'arrived', 'done', pg_temp.id('ann'),
          '2026-12-01 04:30Z');
insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
  values (pg_temp.id('m'), pg_temp.id('ann'), pg_temp.id('mlast'), 'job', -14000);
-- Booked: one with a rate, one without, and one at Bob's.
select pg_temp.job('m', 'booked', 'list', 'ann', '2026-12-28 15:00Z', 10000, 800, 'accepted'),
       pg_temp.job('m', 'norate', 'list', 'ann', '2026-12-29 15:00Z', 10000, null, 'accepted'),
       pg_temp.job('b', 'booked', 'list', 'bob', '2026-12-28 15:00Z', 10000, 800, 'accepted');

set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

-- One call as the API for a person: its answer, or {"error": SQLSTATE}.
create function pg_temp.api(person text, statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  execute 'select ' || statement into answer;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.name_of(job text) returns text language sql stable as $$
  select tag from unnest(array['taxed', 'old', 'dans', 'waits', 'gone', 'cash', 'plain', 'card', 'loose', 'fixed']) tag
   where pg_temp.id('a' || tag)::text = job
$$;
-- "name amount tax" of each line by name: "-" is null, "?" is a key that is not there.
create function pg_temp.lines(items jsonb, id_key text default 'id', cents_key text default 'amount_cents')
returns text language sql stable as $$
  select string_agg(concat_ws(' ', pg_temp.name_of(i ->> id_key), coalesce(i ->> cents_key, '-'),
                              case when i ? 'tax_cents' then coalesce(i ->> 'tax_cents', '-') else '?' end),
                    ', ' order by pg_temp.name_of(i ->> id_key))
    from jsonb_array_elements(items) i
$$;
create function pg_temp.search(person text, customer text, min_cents int default null, max_cents int default null)
returns jsonb language sql as $$
  select pg_temp.api(person, format(
    'jobs.search_jobs(null, null, null, null, null, %L, null, %L, %L, null, null, null, null, 50)',
    case when customer is not null then pg_temp.id('a' || customer) end, min_cents, max_cents))
$$;
-- The jobs table of November 10, read two days later.
create function pg_temp.day_table() returns jsonb language sql as $$
  select pg_temp.api('olive', format(
    'jobs.jobs_table(%L, null, null, null, null, %L, null, null, null, null, null, null, null, null, null, null,
                     null, ''2026-11-12 17:00Z'', null, null, null, null, 50, with_unpaid => true)',
    pg_temp.id('a'), pg_temp.id('aday')))
$$;

-- The job lists

select is(
  array[pg_temp.lines(pg_temp.search('olive', 'day') -> 'items'),
        (select concat_ws(' ', t ->> 'jobs', t ->> 'amount_cents', coalesce(t ->> 'tax_cents', '?'))
           from jsonb_array_elements(pg_temp.search('olive', 'day') -> 'totals') t)],
  array['card 3000 248, cash 10000 800, plain 5000 0', '3 18000 1048'],
  'R1. Given a done job with tax, when the jobs are searched, then its row has the tax and the totals have amount and tax apart'
);
select is(
  array[pg_temp.lines(pg_temp.search('olive', 'list') -> 'items'),
        pg_temp.lines(pg_temp.day_table() -> 'items')],
  array['dans 20000 2000, gone - -, old 5000 0, taxed 10000 800, waits - -',
        'card 3000 248, cash 10000 800, plain 5000 0'],
  'R2. Given a done job without a rate, or closed before B718, then its tax is 0 in every list; an open or canceled job''s is null'
);
select is(
  array[pg_temp.lines(pg_temp.search('olive', 'day', 10000, 10000) -> 'items'),
        coalesce(pg_temp.lines(pg_temp.search('olive', 'day', 10001, 10800) -> 'items'), 'none')],
  array['cash 10000 800', 'none'],
  'R4. Given a min or max amount filter, then it compares the price before tax'
);

create function pg_temp.table_money() returns text language sql as $$
  select concat_ws(' ', t #>> '{totals,paid_cents}', t #>> '{totals,unpaid_cents}',
                   (select string_agg(coalesce(g ->> 'day', 'needs you') || ' ' || (g ->> 'total_cents'), ', '
                                      order by g ->> 'day' nulls first)
                      from jsonb_array_elements(t -> 'groups') g))
    from pg_temp.day_table() t
$$;
create temp table unpaid as select pg_temp.table_money() as money;
create temp table marked as
  select pg_temp.api('olive', format('documents.pay_invoice(%L, %L, ''cash'')', pg_temp.id('a'), pg_temp.id('invoice'))) as answer;
select is(
  array[(select money from unpaid), (select coalesce(answer ->> 'error', answer ->> 'outcome') from marked), pg_temp.table_money()],
  array['8248 10800 needs you 10800, 2026-11-10 8248', 'paid', '19048 0 2026-11-10 19048'],
  'R3. Given a taxed done job, then the jobs table''s paid sum and its day''s sum have the tax, and marking its invoice paid moves the same money from unpaid to paid'
);

-- Settle-ups

create function pg_temp.settle_up(person text, settlement text) returns jsonb language sql as $$
  select pg_temp.api(person, format('analytics.settle_up(%L, %L)', pg_temp.id('a'), pg_temp.id(settlement)))
$$;
create temp table exported as
  select pg_temp.api('olive', format('analytics.settlement_export(%L, %L)', pg_temp.id('a'), pg_temp.id('anns'))) as answer;
select is(
  array[pg_temp.lines(pg_temp.settle_up('olive', 'anns') -> 'jobs', 'job_id'),
        pg_temp.lines((select answer -> 'jobs' from exported)),
        (select answer #>> '{jobs,0,move_cents}' from exported)],
  array['taxed 10000 800', 'taxed 10000 800', '-6800'],
  'R5. Given a taxed job in a settlement, then its settle-up line and its export line have the tax, and the move is as before'
);

select is(
  array[pg_temp.lines(pg_temp.settle_up('olive', 'canceled') -> 'jobs', 'job_id'),
        pg_temp.lines(pg_temp.api('olive', format('analytics.settlement_export(%L, %L)', pg_temp.id('a'),
                                                  pg_temp.id('canceled'))) -> 'jobs')],
  array['gone - -', 'gone - -'],
  'R5. Given a canceled job in a settlement, then its settle-up line and its export line have a null tax'
);

create function pg_temp.to_settle(person text) returns text language sql as $$
  select string_agg(pg_temp.lines(g -> 'jobs', 'job_id', 'cents'), '; ')
    from jsonb_array_elements(
           pg_temp.api(person, format('ledger.jobs_to_settle(%L, 50)', pg_temp.id('a'))) -> 'groups') g
$$;
select is(
  pg_temp.to_settle('olive'), 'fixed -100 800, loose -6800 800',
  'R6. Given a taxed job not settled, then its line in jobs to settle has its whole tax and the same cents as before, also when only a correction is open'
);
select is(
  pg_temp.to_settle('vic'), 'fixed -100 -, loose -6800 -',
  'R6. Given a taxed job not settled, when someone without `job.view_all` reads jobs to settle, then the tax is null'
);

-- What came in

select is(
  (select string_agg((m ->> 'method') || ' ' || (m ->> 'cents'), ', ' order by n)
     from jsonb_array_elements(jobs.day_summary(pg_temp.id('a'), '2026-11-10 23:00Z') -> 'money_in')
          with ordinality x(m, n)),
  'cash 15800, card 3248',
  'R7. Given taxed jobs done today, then the evening summary''s money per method has the tax'
);
create function pg_temp.notice(person text) returns text language sql as $$
  select pg_temp.lines(pg_temp.api(person, 'messaging.notifications_page(null, null, null, 10)') -> 'notifications',
                       'job_id')
$$;
select is(
  array[pg_temp.notice('olive'), pg_temp.notice('hal')],
  array['cash 10000 800', 'cash - -'],
  'R8. Given a closed notice, then it has the tax with `balance.view_all`, and neither amount nor tax without it'
);

-- The month's tax

create function pg_temp.page(b text, month text, tech text default null) returns jsonb language sql as $$
  select analytics.owner_insights_on(pg_temp.id(b), month, case when tech is not null then pg_temp.id(tech) end,
                                     '2026-12-26')
$$;
create function pg_temp.month_tax(b text, month text, tech text default null) returns text language sql as $$
  select case when p ? 'tax_to_hand_over_cents' then coalesce(p ->> 'tax_to_hand_over_cents', 'null')
              else 'missing' end
    from pg_temp.page(b, month, tech) p
$$;
create function pg_temp.tax_in(b text, from_at timestamptz, to_at timestamptz) returns text language plpgsql as $$
declare
  cents text;
begin
  execute 'select jobs.tax_in($1, $2, $3)::text' into cents using pg_temp.id(b), from_at, to_at;
  return cents;
exception when undefined_function then
  return 'missing';
end
$$;
select is(
  array[pg_temp.month_tax('m', '2026-11'), pg_temp.month_tax('m', '2026-10'), pg_temp.month_tax('m', '2026-12'),
        pg_temp.month_tax('m', '2026-09'), pg_temp.month_tax('m', '2026-11', 'ann'), pg_temp.month_tax('b', '2026-11')],
  array['2800', '3000', '4000', '0', 'null', '6000'],
  'R9. Given taxed jobs done in a month, then the month''s tax is their sum by close day in the business''s time zone; null for one tech'
);
select is(
  array[pg_temp.tax_in('m', '2026-11-01 04:00Z', '2026-12-01 05:00Z'),
        pg_temp.tax_in('m', '2026-11-01 04:31Z', '2026-12-01 05:00Z'),
        pg_temp.tax_in('m', '2026-11-01 04:30Z', '2026-12-01 04:30Z')],
  array['2800', '2000', '800'],
  'R9. Given a time from and to, then `jobs.tax_in` counts jobs done from it and before the end; not canceled, deleted, other months'' or another business''s jobs'
);
select is(
  (select string_agg(p.proname, ', ' order by p.proname)
     from pg_proc p
    where p.pronamespace = 'jobs'::regnamespace
      and p.proname in ('settle_up_rows', 'settled_rows', 'money_rows', 'booked_in', 'tax_in')
      and not has_function_privilege('jovi_api', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')),
  'booked_in, money_rows, settle_up_rows, settled_rows, tax_in',
  'R9. Given `jobs.tax_in` and the four functions made again, then no API or app role can call them'
);

-- mlast: $200 cash at 10%, 40% to Ann. The sums of what a correction sends, as the API makes them.
create function pg_temp.correct_last(rate int, move int) returns text language sql as $$
  select coalesce(a ->> 'outcome', a ->> 'error')
    from pg_temp.api('olive', format('jobs.correct_amount(%L, %L, %L::jsonb)', pg_temp.id('m'), pg_temp.id('mlast'),
           jsonb_build_object('amount_cents', 10000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
             'tech_percent', 40, 'tech_share_cents', 4000, 'business_share_cents', 6000, 'tax_basis_points', rate,
             'tax_cents', 10000 * rate / 10000, 'tech_shares_tax', false, 'balance_change_cents', move,
             'reason', 'Wrong price'))) a
$$;
create temp table fixes (step text, outcome text, november text, december text);
insert into fixes select 'amount', pg_temp.correct_last(1000, -7000);
update fixes set november = pg_temp.month_tax('m', '2026-11'), december = pg_temp.month_tax('m', '2026-12')
 where step = 'amount';
insert into fixes select 'rate', pg_temp.correct_last(null, -6000);
update fixes set november = pg_temp.month_tax('m', '2026-11'), december = pg_temp.month_tax('m', '2026-12')
 where step = 'rate';
select is(
  (select array_agg(concat_ws(' ', step, outcome, november, december) order by step) from fixes),
  array['amount corrected 1800 4000', 'rate corrected 800 4000'],
  'R10. Given a corrected amount or rate, then the month''s tax follows it, in the month of the close'
);

-- The forecast

create function pg_temp.booked(items jsonb) returns text language sql stable as $$
  select string_agg(concat_ws(' ', i ->> 'quoted_price_cents', coalesce(i ->> 'tax_basis_points', '-'),
                              coalesce(i ->> 'tech_shares_tax', '?')),
                    ', ' order by i ->> 'tax_basis_points' nulls last, i ->> 'day')
    from jsonb_array_elements(items) i
$$;
create function pg_temp.booked_in(b text) returns text language sql stable as $$
  select pg_temp.booked(jsonb_agg(to_jsonb(r)))
    from jobs.booked_in(pg_temp.id(b), '2026-12-01 05:00Z', '2027-01-01 05:00Z') r
$$;
select is(
  array[pg_temp.booked_in('m'), pg_temp.booked_in('b')],
  array['10000 800 true, 10000 - true', '10000 800 false'],
  'R11. Given a booked job, then the forecast rows have its rate and the business''s choice'
);
select is(
  array[pg_temp.booked(pg_temp.page('m', '2026-12') -> 'booked'),
        pg_temp.booked(analytics.own_month_on(pg_temp.id('m'), pg_temp.id('ann'), '2026-12', '2026-12-26') -> 'booked'),
        pg_temp.booked(analytics.returning_customers_on(pg_temp.id('m'), '2026-12', true, '2026-12-26') -> 'booked')],
  array_fill('10000 800 true, 10000 - true'::text, array[3]),
  'R11. Given a booked job, then the owner''s page, a tech''s month and Returning customers all read its rate and the business''s choice'
);

-- Permissions

create function pg_temp.owner_page(person text, b text) returns text language sql as $$
  select coalesce(a ->> 'error', nullif(a ->> 'outcome', 'ok'), a ->> 'tax_to_hand_over_cents', 'missing')
    from pg_temp.api(person, format('analytics.owner_insights(%L, ''2026-11'', null)', pg_temp.id(b))) a
$$;
select is(
  array[pg_temp.lines(pg_temp.search('ann', 'list') -> 'items'),
        pg_temp.lines(pg_temp.settle_up('ann', 'anns') -> 'jobs', 'job_id'),
        pg_temp.settle_up('ann', 'dans') ->> 'outcome',
        coalesce(pg_temp.lines(pg_temp.search('bob', 'list') -> 'items'), 'none'),
        pg_temp.settle_up('bob', 'anns') ->> 'outcome',
        pg_temp.api('bob', format('ledger.jobs_to_settle(%L, 50)', pg_temp.id('a'))) ->> 'outcome',
        pg_temp.owner_page('ann', 'm'), pg_temp.owner_page('olive', 'b'), pg_temp.owner_page('bob', 'b')],
  array['gone - -, old 5000 0, taxed 10000 800, waits - -', 'taxed 10000 800', 'not_found', 'none', 'not_found',
        'not_found', '42501', 'not_found', '6000'],
  'R25. Given a tech, then they see tax only on their own jobs and settle-ups; business A never sees B''s; without `analytics.view_all` there is no month''s tax'
);

select * from finish();
rollback;
