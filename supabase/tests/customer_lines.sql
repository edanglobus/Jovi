-- B1008, B1009 acceptance in the database: a service fee and a part's customer price.
-- Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5('b1008 ' || name)::uuid
$$;

-- Olive owns Key Pro, Mike (35%) is its tech. Every job is Mike's and arrived.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555108' || n, now() from (values ('olive', '0001'), ('mike', '0002')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555108' || n, p from (values ('olive', '0001'), ('mike', '0002')) x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  values (pg_temp.id('shop'), 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('owner'), pg_temp.id('shop'), 'owner', 'Owner'),
  (pg_temp.id('tech'), pg_temp.id('shop'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('shop'), pg_temp.id('owner'), key from identity.permissions
  union all select pg_temp.id('shop'), pg_temp.id('tech'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.id('shop'), pg_temp.id('olive'), pg_temp.id('owner'), null),
  (pg_temp.id('shop'), pg_temp.id('mike'), pg_temp.id('tech'), 35);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  values (pg_temp.id('type'), pg_temp.id('shop'), 'lockout', 'House lockout', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  values (pg_temp.id('cust'), pg_temp.id('shop'), '+15551089330', 'Lucy', '14 Park Row', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.id(n), pg_temp.id('shop'), pg_temp.id('cust'), pg_temp.id('type'), '14 Park Row', pg_temp.id('olive')
    from unnest(array['lines', 'plain', 'inside', 'later', 'odd', 'over', 'many', 'low', 'quoted']) n;
update jobs.jobs set tech_id = pg_temp.id('mike');
update jobs.jobs set status = 'accepted';
update jobs.jobs set status = 'on_the_way';
update jobs.jobs set status = 'arrived';

grant usage on schema extensions to jovi_api;
create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
                     json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;
create function pg_temp.part(customer bigint, quantity int default 1, line_name text default 'Deadbolt') returns jsonb language sql as $$
  select jsonb_build_object('name', line_name, 'quantity', quantity, 'cost_cents', 4000, 'paid_by', 'tech',
                            'customer_cents', customer)
$$;
-- $259.00 with the card, so the business has the money: the shares don't depend on the lines.
create function pg_temp.close(n text, fee bigint, parts jsonb) returns jsonb language sql as $$
  select jobs.close_job(pg_temp.id('shop'), pg_temp.id(n), 'done', jsonb_build_object(
    'amount_cents', 25900, 'payment_method', 'card', 'paid_to', 'business', 'tech_percent', 35,
    'tech_share_cents', 11665, 'business_share_cents', 14235, 'balance_change_cents', 11665,
    'tax_basis_points', 663, 'tax_cents', 1717, 'tech_shares_tax', false,
    'service_fee_cents', fee, 'parts', parts), null)
$$;
create function pg_temp.lines(fee bigint, job bigint, parts jsonb) returns jsonb language sql as $$
  select jsonb_build_object('job_cents', job, 'service_fee_cents', fee, 'parts', parts)
$$;
create function pg_temp.receipt(n text) returns jsonb language sql as $$
  select messaging.receipt_page(pg_temp.id('shop'), pg_temp.id(n), null)
$$;
create function pg_temp.correct(n text, amount bigint) returns jsonb language sql as $$
  select jobs.correct_amount(pg_temp.id('shop'), pg_temp.id(n), jsonb_build_object(
    'reason', 'Typed it wrong', 'amount_cents', amount, 'tech_share_cents', 4000,
    'business_share_cents', amount - 4000, 'balance_change_cents', 4000))
$$;

select pg_temp.as_caller('mike');
create temp table closed on commit drop as
  select n, pg_temp.close(n, fee, parts) as answer from (values
    ('lines', 4900::bigint, jsonb_build_array(pg_temp.part(7500))),
    ('plain', null, jsonb_build_array(pg_temp.part(null))),
    ('inside', 4900, jsonb_build_array(pg_temp.part(null))),
    ('quoted', 4900, jsonb_build_array(pg_temp.part(7500))),
    ('odd', null, jsonb_build_array(pg_temp.part(1000, 3))),
    ('many', 4900, (select jsonb_agg(pg_temp.part(100)) from generate_series(1, 49)))) x(n, fee, parts);
grant select on closed to public;

select is(answer -> 'close' -> 'money' -> 'customer_lines',
          pg_temp.lines(4900, 13500, '[{"name": "Deadbolt", "quantity": 1, "customer_cents": 7500}]'),
          'the close answers the job''s own line, the fee and the part')
  from closed where n = 'lines';
select is(answer -> 'close' -> 'money' -> 'parts' -> 0 -> 'cost_cents', '4000', 'the people of the business see the cost')
  from closed where n = 'lines';
select is(answer -> 'close' -> 'money' -> 'parts' -> 0 -> 'customer_cents', '7500', 'and the customer''s price beside it')
  from closed where n = 'lines';
select is(answer -> 'close' -> 'money' -> 'customer_lines', 'null', 'no fee and no customer price: no lines')
  from closed where n = 'plain';
select is(answer -> 'close' -> 'money' -> 'customer_lines', pg_temp.lines(4900, 21000, '[]'),
          'a part with no customer price is inside the job''s own line')
  from closed where n = 'inside';
select throws_ok($$select pg_temp.close('over', 20000, jsonb_build_array(pg_temp.part(7500)))$$, '22023', null,
                 'lines above the amount are refused');

-- Not paid: the fee waits with the job.
select is(jobs.close_job(pg_temp.id('shop'), pg_temp.id('later'), 'done', jsonb_build_object(
            'not_paid', true, 'price_cents', 25900, 'tax_basis_points', 663, 'agreed_percent', 35,
            'agreed_shares_tax', false, 'tech_owns', false, 'service_fee_cents', 4900,
            'parts', jsonb_build_array(pg_temp.part(7500))), null) ->> 'outcome', 'closed', 'a not paid close takes a fee');
select is(jobs.mark_paid(pg_temp.id('shop'), pg_temp.id('later'), jsonb_build_object(
            'amount_cents', 25900, 'payment_method', 'card', 'paid_to', 'business', 'tech_percent', 35,
            'tech_share_cents', 11665, 'business_share_cents', 14235, 'balance_change_cents', 11665))
            -> 'close' -> 'money' -> 'customer_lines',
          pg_temp.lines(4900, 13500, '[{"name": "Deadbolt", "quantity": 1, "customer_cents": 7500}]'),
          'Mark paid keeps the lines');

select is(jobs.close_job(pg_temp.id('shop'), pg_temp.id('low'), 'done', jsonb_build_object(
            'not_paid', true, 'price_cents', null, 'tax_basis_points', 663, 'agreed_percent', 35,
            'agreed_shares_tax', false, 'tech_owns', false, 'service_fee_cents', 4900), null) ->> 'outcome', 'closed',
          'a not paid close with no price yet takes a fee');
select is(jobs.mark_paid(pg_temp.id('shop'), pg_temp.id('low'), jsonb_build_object(
            'amount_cents', 4000, 'payment_method', 'card', 'paid_to', 'business', 'tech_percent', 35,
            'tech_share_cents', 1400, 'business_share_cents', 2600, 'balance_change_cents', 1400))
            -> 'close' -> 'money' -> 'customer_lines', 'null', 'marked paid below the fee: one line');

-- What the customer gets.
select pg_temp.as_owner();
select is(pg_temp.receipt('lines') -> 'lines',
          '{"jobCents": 13500, "serviceFeeCents": 4900, "parts": [{"name": "Deadbolt", "quantity": 1, "amountCents": 7500}]}',
          'the receipt page gets the customer''s lines');
select is(pg_temp.receipt('plain') -> 'lines', 'null', 'a receipt with no lines says so');
select unalike(pg_temp.receipt(n)::text, '%cost%', n || ': the cost is not in what the receipt page gets')
  from unnest(array['lines', 'plain', 'inside', 'odd']) n;
select unalike(pg_temp.receipt(n)::text, '%paid_by%', n || ': nor who paid') from unnest(array['lines', 'plain', 'inside', 'odd']) n;
select unalike(pg_temp.receipt(n)::text, '%Deadbolt%', n || ': a part inside the price is not named') from unnest(array['plain', 'inside']) n;
update customers.customers set email = 'lucy@example.com' where id = pg_temp.id('cust');
create temp table emailed on commit drop as
  select messaging.receipt_email(pg_temp.id('shop'), pg_temp.id('lines'),
           (select e.id from jobs.job_events e where e.job_id = pg_temp.id('lines') and e.to_status = 'done')) as answer;
select is(answer -> 'lines', pg_temp.receipt('lines') -> 'lines', 'the receipt email gets the same lines') from emailed;
select unalike(answer::text, '%cost%', 'and no cost') from emailed;
select unalike(answer::text, '%paid_by%', 'nor who paid') from emailed;

-- An approved estimate of the same total: the close's lines still win.
insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points, valid_days, subtotal_cents, tax_cents,
                            total_cents, created_by, sent_at, valid_until, decided_at, decided_how, decided_by)
  values (pg_temp.id('est'), pg_temp.id('shop'), pg_temp.id('quoted'), 1001, 1, 'approved', 663, 30, 25900, 1717, 27617,
          pg_temp.id('olive'), now(), now() + interval '30 days', now(), 'phone', pg_temp.id('olive'));
select pg_temp.as_caller('olive');
create temp table invoiced on commit drop as
  select n, documents.create_invoice(pg_temp.id('shop'), pg_temp.id(n), '{}') -> 'invoice' as answer
    from unnest(array['lines', 'plain', 'odd', 'many', 'quoted']) n;
select is((select jsonb_agg(jsonb_build_array(l -> 'text', l -> 'quantity', l -> 'unit_cents')) from jsonb_array_elements(answer -> 'lines') l),
          '[["House lockout", 1, 13500], ["Service fee", 1, 4900], ["Deadbolt", 1, 7500]]', n || ': the invoice has the lines')
  from invoiced where n in ('lines', 'quoted');
select is((select jsonb_agg(l -> 'unit_cents') from jsonb_array_elements(answer -> 'lines') l), '[25900]',
          'no lines: one line, as before') from invoiced where n = 'plain';
select is(answer -> 'lines' -> 1 ->> 'text', 'Deadbolt x3', 'a price that does not divide is one line for all')
  from invoiced where n = 'odd';
select is(jsonb_array_length(answer -> 'lines'), 1, 'more lines than an invoice holds: one line') from invoiced where n = 'many';
select unalike(answer::text, '%cost%', n || ': no cost in the invoice') from invoiced;
select unalike(answer::text, '%paid_by%', n || ': nor who paid') from invoiced;
select unalike(answer::text, '%Deadbolt%', 'a part inside the price is not in the invoice') from invoiced where n = 'plain';

-- The owner's money and a correction.
select is(jobs.job_money(pg_temp.id('shop'), pg_temp.id('lines')) -> 'money' -> 'parts' -> 0,
          '{"name": "Deadbolt", "quantity": 1, "cost_cents": 4000, "paid_by": "tech", "customer_cents": 7500}',
          'the owner sees each part');
select is(pg_temp.correct('lines', 10000) -> 'close' -> 'money' -> 'customer_lines', 'null',
          'an amount below the fee and parts: one line');
select is(pg_temp.correct('lines', 30000) -> 'close' -> 'money' -> 'customer_lines' -> 'job_cents', '17600',
          'a new amount changes the job''s own line');
select pg_temp.as_owner();
select throws_ok(format('update jobs.jobs set service_fee_cents = 1 where id = %L', pg_temp.id('lines')), '55000', null,
                 'a closed job keeps its fee');

select * from finish();
rollback;
