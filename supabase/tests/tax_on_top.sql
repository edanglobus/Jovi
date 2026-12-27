-- B718 acceptance (Database): tax on top of a job's price.
-- Spec: agent-os/specs/2026-12-26-0900-tax-on-top
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Fixtures, written as the database owner. Olive owns Key Pro (saved rate 10%); Ann (40%) is its tech.
create function pg_temp.id(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000718' || n)::uuid
$$;
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('0a0'), '+15557180001', now()), (pg_temp.id('0a1'), '+15557180002', now()),
  (pg_temp.id('0b0'), '+15557180003', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('0a0'), '+15557180001', 'Olive'), (pg_temp.id('0a1'), '+15557180002', 'Ann'),
  (pg_temp.id('0b0'), '+15557180003', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent, tax_basis_points) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York', 40, 1000),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago', 35, null);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0ad'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('0ae'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('0bd'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, r, key from identity.permissions,
         (values (pg_temp.id('00a'), pg_temp.id('0ad')), (pg_temp.id('00b'), pg_temp.id('0bd'))) v(b, r)
  union all
  select pg_temp.id('00a'), pg_temp.id('0ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.id('00a'), pg_temp.id('0a0'), pg_temp.id('0ad'), null),
  (pg_temp.id('00a'), pg_temp.id('0a1'), pg_temp.id('0ae'), 40),
  (pg_temp.id('00b'), pg_temp.id('0b0'), pg_temp.id('0bd'), null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0e1'), pg_temp.id('00a'), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('0f1'), pg_temp.id('00a'), '+15551118718', 'Carla', 'carla@example.com', '1 Main St', 9);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, quoted_price_cents, created_by)
  select pg_temp.id((100 + n)::text), pg_temp.id('00a'), pg_temp.id('0f1'), pg_temp.id('0e1'), '1 Main St',
         20000, pg_temp.id('0a0')
    from generate_series(1, 16) n;

create function pg_temp.job(n int) returns uuid language sql as $$ select pg_temp.id((100 + n)::text) $$;

-- Ann took every job but 11 to 16 and is there.
do $$
declare s text;
begin
  update jobs.jobs set tech_id = pg_temp.id('0a1')
   where id in (select pg_temp.job(n) from generate_series(1, 10) n);
  foreach s in array array['offered', 'accepted', 'on_the_way', 'arrived'] loop
    update jobs.jobs set status = s where id in (select pg_temp.job(n) from generate_series(1, 10) n);
  end loop;
end
$$;

grant usage on schema extensions to jovi_api;

-- One statement as the API for a caller: its answer, or its SQLSTATE.
create function pg_temp.api(who text, statement text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  execute 'select (' || statement || ')::text' into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;
create function pg_temp.try(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then return sqlstate;
end
$$;

-- $100 job as the API sends it: 8% tax, the tech gets 40%, the business keeps the tax.
create function pg_temp.money(changes jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('amount_cents', 10000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
    'tech_percent', 40, 'tech_share_cents', 4000, 'business_share_cents', 6000,
    'tax_basis_points', 800, 'tax_cents', 800, 'tech_shares_tax', false,
    'balance_change_cents', -6800) || changes
$$;
create function pg_temp.done(n int, changes jsonb default '{}') returns text language sql as $$
  select pg_temp.api('0a1', format('jobs.close_job(%L, %L, ''done'', %L::jsonb, null)', pg_temp.id('00a'),
                                   pg_temp.job(n), pg_temp.money(changes)))
$$;
create function pg_temp.correct(n int, changes jsonb) returns text language sql as $$
  select pg_temp.api('0a0', format('jobs.correct_amount(%L, %L, %L::jsonb)', pg_temp.id('00a'), pg_temp.job(n),
                                   pg_temp.money(changes) || '{"reason": "Wrong price"}'))
$$;
create function pg_temp.saved(n int) returns text language sql as $$
  select concat_ws(' ', j.amount_cents, coalesce(j.tax_basis_points::text, '-'), coalesce(j.tax_cents::text, '-'),
                   coalesce(j.tech_shares_tax::text, '-'),
                   (select sum(e.cents) from ledger.entries e where e.job_id = j.id))
    from jobs.jobs j where j.id = pg_temp.job(n)
$$;

-- The rate on a job

create temp table made as
  select pg_temp.api('0a0', format(
    'jobs.create_job(%L, %L, ''+15551118719'', ''Dora'', ''2 Main St'', %L, null, false, 10000, null, null,
                     ''{}'', false, null, 825)', pg_temp.id('201'), pg_temp.id('00a'), pg_temp.id('0e1')))::jsonb as answer;
select is(
  array[(select answer -> 'job' ->> 'tax_basis_points' from made),
        pg_temp.api('0a0', format('jobs.job_detail(%L, %L) -> ''job'' ->> ''tax_basis_points''',
                                  pg_temp.id('00a'), pg_temp.id('201')))],
  array['825', '825'],
  'Given a rate on create, then the answer and the job detail have it'
);
create function pg_temp.edit(changes jsonb) returns text language sql as $$
  select pg_temp.api('0a0', format('jobs.edit_job(%L, %L, %L::jsonb) -> ''job'' ->> ''tax_basis_points''',
                                   pg_temp.id('00a'), pg_temp.id('201'), changes))
$$;
select is(
  array[pg_temp.edit('{"tax_basis_points": 700}'), pg_temp.edit('{"urgent": true}'),
        coalesce(pg_temp.edit('{"tax_basis_points": null}'), 'none'), pg_temp.edit('{"tax_basis_points": 10001}'),
        pg_temp.edit('{"tax_basis_points": -1}')],
  array['700', '700', 'none', '23514', '23514'],
  'Given an edit with a rate, then the job has it; left out keeps it, null clears it, out of range is refused'
);

-- Close

update jobs.jobs set tax_basis_points = 800 where id = pg_temp.job(1);
select is(
  pg_temp.api('0a1', format('(jobs.close_view(%1$L, %2$L, ''done'') ->> ''tax_basis_points'') || '' '' ||
                             (jobs.close_view(%1$L, %2$L, ''done'') ->> ''tech_shares_tax'')',
                            pg_temp.id('00a'), pg_temp.job(1))),
  '800 false',
  'Given a job with a rate, when it is read for a close, then the answer has it and who keeps the tax'
);
create temp table closed as select pg_temp.done(1)::jsonb as answer;
select is(
  array[(select concat_ws(' ', answer ->> 'outcome', answer -> 'close' -> 'money' ->> 'tax_basis_points',
                          answer -> 'close' -> 'money' ->> 'tax_cents') from closed),
        pg_temp.saved(1)],
  array['closed 800 800', '10000 800 800 false -6800'],
  'Given a cash close with a rate, then the job keeps the rate and the tax, and the tech owes the business its share and the tax'
);
-- The apps show both prices (B795, agent-os/specs/2026-12-26-2030-told-and-closed-price).
select is(
  pg_temp.api('0a0', format('jobs.job_detail(%L, %L) -> ''job'' ->> ''quoted_price_cents''',
                            pg_temp.id('00a'), pg_temp.job(1))),
  '20000',
  'Given a job told $200 and closed at $100, then its detail still has the price told'
);
select is(
  array[pg_temp.done(2, '{"tech_share_cents": 4320, "business_share_cents": 5680, "tech_shares_tax": true,
                          "balance_change_cents": -6480}')::jsonb ->> 'outcome', pg_temp.saved(2),
        pg_temp.done(3, '{"payment_method": "card", "paid_to": "business", "balance_change_cents": 4000}')::jsonb
          ->> 'outcome', pg_temp.saved(3)],
  array['closed', '10000 800 800 true -6480', 'closed', '10000 800 800 false 4000'],
  'Given a business that splits the tax, then the tech owes less; given the business took the money, then it owes the tech''s share'
);
select is(
  array[pg_temp.done(4, '{"tax_cents": 801, "balance_change_cents": -6801}'),
        pg_temp.done(4, '{"balance_change_cents": -6000}'),
        pg_temp.done(4, '{"tax_basis_points": null}'),
        pg_temp.done(4, '{"tax_cents": null, "balance_change_cents": -6000}'),
        pg_temp.done(4, '{"tax_basis_points": 10001, "tax_cents": 10001, "balance_change_cents": -16001}')],
  array['23514', '22023', '23514', '23514', '23514'],
  'Given a move or a tax that does not match the amount, rate and payer, then the close is refused'
);
select is(
  array[(pg_temp.api('0a1', format('jobs.close_job(%L, %L, ''done'', %L::jsonb, null)', pg_temp.id('00a'), pg_temp.job(4),
           pg_temp.money('{"balance_change_cents": -6000}')
             - array['tax_basis_points', 'tax_cents', 'tech_shares_tax']))::jsonb) ->> 'outcome', pg_temp.saved(4)],
  array['closed', '10000 - - false -6000'],
  'Given the API version from before, when it closes a job, then there is no tax'
);

-- Locked

select is(
  array(select pg_temp.try(format('update jobs.jobs set %s where id = %L', change, pg_temp.job(1)))
          from unnest(array['tax_basis_points = 700, tax_cents = 700', 'tax_basis_points = null, tax_cents = null',
                            'tech_shares_tax = true']) change),
  array_fill('55000'::text, array[3]),
  'Given a closed job, then its tax can''t be changed any other way'
);

-- Corrections

update identity.businesses set tech_shares_tax = true where id = pg_temp.id('00a');
select is(
  pg_temp.api('0a0', format('concat_ws('' '', jobs.correct_view(%1$L, %2$L) ->> ''tax_basis_points'',
                                       jobs.correct_view(%1$L, %2$L) ->> ''tech_shares_tax'',
                                       jobs.correction_peek(%1$L, %2$L) ->> ''tax_cents'',
                                       jobs.correction_peek(%1$L, %2$L) ->> ''tech_shares_tax'')',
                            pg_temp.id('00a'), pg_temp.job(1))),
  '800 false 800 false',
  'Given the business''s choice changes after a close, then a correction of that job still reads the choice it closed with'
);
select is(
  array[pg_temp.correct(1, '{"amount_cents": 20000, "tech_share_cents": 8000, "business_share_cents": 12000,
                             "balance_change_cents": -13600}')::jsonb ->> 'correction_cents', pg_temp.saved(1),
        pg_temp.correct(1, '{"amount_cents": 20000, "tech_share_cents": 8000, "business_share_cents": 12000,
                             "tax_basis_points": 1000, "balance_change_cents": -14000}')::jsonb ->> 'correction_cents',
        pg_temp.saved(1),
        pg_temp.correct(1, '{"amount_cents": 20000, "tech_share_cents": 8000, "business_share_cents": 12000,
                             "tax_basis_points": null, "balance_change_cents": -12000}')::jsonb ->> 'correction_cents',
        pg_temp.saved(1)],
  array['-6800', '20000 800 1600 false -13600', '-400', '20000 1000 2000 false -14000',
        '2000', '20000 - - false -12000'],
  'Given a correction, then the tax follows the amount and the rate sent, and the ledger gets the difference'
);
select is(
  pg_temp.correct(3, '{"payment_method": "card", "paid_to": "business", "balance_change_cents": -6800}'),
  '22023',
  'Given a correction whose move does not match, then it is refused'
);

-- A job closed before this has no tax and no choice.
update jobs.jobs set tech_id = pg_temp.id('0a1') where id = pg_temp.job(11);
set local session_replication_role = replica;
update jobs.jobs set status = 'done', amount_cents = 10000, payment_method = 'cash', paid_to = 'tech', tech_percent = 40,
       tech_share_cents = 4000, business_share_cents = 6000, closed_at = now(), closed_by = pg_temp.id('0a1')
 where id = pg_temp.job(11);
insert into jobs.job_events (id, business_id, job_id, from_status, to_status, user_id, occurred_at)
  values (gen_random_uuid(), pg_temp.id('00a'), pg_temp.job(11), 'arrived', 'done', pg_temp.id('0a1'), now());
set local session_replication_role = origin;
create temp table old_job as
  select pg_temp.api('0a0', format('jobs.job_money(%L, %L) -> ''money''', pg_temp.id('00a'), pg_temp.job(11)))::jsonb as money;
select is(
  array[(select concat_ws(' ', money ->> 'tax_cents', coalesce(money ->> 'tax_basis_points', '-')) from old_job),
        pg_temp.correct(11, '{"amount_cents": 5000, "tech_share_cents": 2000, "business_share_cents": 3000,
                              "tax_basis_points": null, "balance_change_cents": -3000}')::jsonb ->> 'outcome',
        pg_temp.saved(11)],
  array['0 -', 'corrected', '5000 - - - -3000'],
  'Given a job closed before this, then it reads no tax, and a correction of it writes the same move as before'
);

-- Who keeps the tax

create function pg_temp.choose(who text, business text, shares text) returns text language sql as $$
  select pg_temp.api(who, format('identity.update_business(%L, null, null, false, null, null, false, null, false, null,
                                    new_tech_shares_tax => %s)', pg_temp.id(business), shares))
$$;
select is(
  array[pg_temp.choose('0a0', '00a', 'false')::jsonb -> 'business' ->> 'tech_shares_tax',
        pg_temp.choose('0a0', '00a', 'true')::jsonb -> 'business' ->> 'tech_shares_tax',
        pg_temp.choose('0a0', '00a', 'null')::jsonb -> 'business' ->> 'tech_shares_tax',
        pg_temp.choose('0b0', '00b', 'null')::jsonb -> 'business' ->> 'tech_shares_tax',
        pg_temp.choose('0a1', '00a', 'false'), pg_temp.choose('0b0', '00a', 'false')],
  array['false', 'true', 'true', 'false', '42501', '42501'],
  'Given the owner saves who keeps the tax, then the business has it; left out keeps it, and it starts as the business; a tech or another owner is refused'
);

-- Approved estimate

create function pg_temp.estimate(n int) returns uuid language sql as $$
  insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points, valid_days,
                              subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.id('00a'), pg_temp.job(n), 3000 + n, 1, 'draft', 825, 30, 0, 0, 0, pg_temp.id('0a0'))
  returning id
$$;
do $$
declare n int; e uuid;
begin
  foreach n in array array[5, 6, 12] loop
    e := pg_temp.estimate(n);
    insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
      values (pg_temp.id('00a'), e, 1, 'Rekey', 2, 4500, 9000);
    update jobs.estimates set subtotal_cents = 9000, tax_cents = 743, total_cents = 9743 where id = e;
  end loop;
end
$$;
create function pg_temp.approve(n int) returns text language sql as $$
  select pg_temp.api('0a0', format('jobs.decide_estimate_by_hand(%L, %L, ''approved'', ''phone'', 9743)',
    pg_temp.id('00a'), (select e.id from jobs.estimates e where e.job_id = pg_temp.job(n))))::jsonb ->> 'outcome'
$$;
create temp table approved as select array[pg_temp.approve(5), pg_temp.approve(6), pg_temp.approve(12)] as outcomes;
select is(
  (select outcomes from approved) || array[(select concat_ws(' ', quoted_price_cents, tax_basis_points) from jobs.jobs where id = pg_temp.job(5))],
  array['decided', 'decided', 'decided', '9000 825'],
  'Given an estimate with tax is approved, then the job''s price is its amount before tax and the job has its rate'
);

-- Invoices

create function pg_temp.invoice(n int, input jsonb default '{}') returns text language sql as $$
  select concat_ws(' ', a -> 'invoice' ->> 'subtotal_cents', a -> 'invoice' ->> 'tax_basis_points',
                   a -> 'invoice' ->> 'total_cents', coalesce(a -> 'invoice' ->> 'estimate_number', '-'))
    from (select pg_temp.api('0a0', format('documents.create_invoice(%L, %L, %L::jsonb)', pg_temp.id('00a'),
                                           pg_temp.job(n), input))::jsonb as a) x
$$;
update jobs.jobs set tax_basis_points = 500 where id = pg_temp.job(13);
select is(
  array[pg_temp.invoice(13), pg_temp.invoice(14), pg_temp.invoice(15, '{"tax_basis_points": 0}'), pg_temp.invoice(12)],
  array['20000 500 21000 -', '20000 1000 22000 -', '20000 0 20000 -', '9000 825 9743 3012'],
  'Given an open job, then its invoice has the job''s own rate, else the business''s saved one, a sent rate wins, and an approved estimate is copied'
);
select is(
  array[pg_temp.invoice(3), pg_temp.invoice(4), pg_temp.invoice(11)],
  array['10000 800 10800 -', '10000 0 10000 -', '5000 0 5000 -'],
  'Given a done job, then its invoice has the rate it closed with, and none when it closed without'
);
select is(
  array[pg_temp.done(5, '{"amount_cents": 9000, "tech_share_cents": 3600, "business_share_cents": 5400,
                          "tax_basis_points": 825, "tax_cents": 743, "balance_change_cents": -6143}')::jsonb ->> 'outcome',
        pg_temp.invoice(5),
        pg_temp.done(6, '{"amount_cents": 9000, "tech_share_cents": 3600, "business_share_cents": 5400,
                          "tax_basis_points": null, "tax_cents": null, "balance_change_cents": -5400}')::jsonb ->> 'outcome',
        pg_temp.invoice(6)],
  array['closed', '9000 825 9743 3005', 'closed', '9000 0 9000 -'],
  'Given a done job with an approved estimate, then the invoice copies it only when it is what was charged, tax included'
);

-- A job closed before this at the estimate's total: the copy still equals what was charged.
insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points, valid_days,
                            subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.id('00a'), pg_temp.job(16), 3016, 1, 'draft', 825, 30, 9000, 743, 9743, pg_temp.id('0a0'));
insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  select business_id, id, 1, 'Rekey', 2, 4500, 9000 from jobs.estimates where job_id = pg_temp.job(16);
select pg_temp.approve(16) as approved \gset
set local session_replication_role = replica;
update jobs.jobs set status = 'done', amount_cents = 9743, tax_basis_points = null, payment_method = 'cash',
       paid_to = 'tech', tech_percent = 40, tech_share_cents = 3897, business_share_cents = 5846, closed_at = now(),
       closed_by = pg_temp.id('0a1'), tech_id = pg_temp.id('0a1')
 where id = pg_temp.job(16);
set local session_replication_role = origin;
select is(
  pg_temp.invoice(16), '9000 825 9743 3016',
  'Given a job closed before this at an approved estimate''s total, then its invoice still copies the estimate'
);

-- Receipt

select is(
  (select array[concat_ws(' ', r ->> 'amountCents', r ->> 'taxBasisPoints', r ->> 'taxCents'),
                concat_ws(' ', o ->> 'amountCents', o ->> 'taxBasisPoints', o ->> 'taxCents')]
     from jobs.receipt_job(pg_temp.id('00a'), pg_temp.job(3)) r, jobs.receipt_job(pg_temp.id('00a'), pg_temp.job(4)) o),
  array['10000 800 800', '10000 0 0'],
  'Given a done job, then its receipt has the tax; without tax it is 0'
);

select ok(
  not has_function_privilege('jovi_api', 'identity.saved_tax_rate(uuid)', 'execute')
  and not has_function_privilege('jovi_api', 'jobs.tech_move_cents(jobs.jobs)', 'execute'),
  'Given the new inside functions, then jovi_api can''t call them'
);

select * from finish();
rollback;
