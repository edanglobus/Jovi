-- B933 acceptance in the database: a job closed as not paid, and Mark paid.
-- Spec: agent-os/specs/2026-12-29-1700-close-not-paid
-- The API's side, retries and two people at once: close-not-paid.routes.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5('b933 ' || name)::uuid
$$;

-- Olive owns Key Pro, Ann (30%) and Dan are its techs. Every job is Ann's and arrived, `own` is Olive's.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555933' || n, now() from (values ('olive', '0001'), ('ann', '0002'), ('dan', '0003')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555933' || n, p from (values ('olive', '0001'), ('ann', '0002'), ('dan', '0003')) x(p, n);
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
  (pg_temp.id('shop'), pg_temp.id('ann'), pg_temp.id('tech'), 30),
  (pg_temp.id('shop'), pg_temp.id('dan'), pg_temp.id('tech'), null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  values (pg_temp.id('type'), pg_temp.id('shop'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  values (pg_temp.id('cust'), pg_temp.id('shop'), '+15551239330', 'Grace', '7 Cedar Ct', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.id(n), pg_temp.id('shop'), pg_temp.id('cust'), pg_temp.id('type'), '7 Cedar Ct', pg_temp.id('olive')
    from unnest(array['price', 'none', 'invoiced', 'paid', 'own', 'open', 'billed']) n;
update jobs.jobs set tech_id = pg_temp.id(case when id = pg_temp.id('own') then 'olive' else 'ann' end);
update jobs.jobs set status = 'accepted';
update jobs.jobs set status = 'on_the_way' where id <> pg_temp.id('open');
update jobs.jobs set status = 'arrived' where id <> pg_temp.id('open');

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
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- As the API sends them. The rate is 10%.
create function pg_temp.not_paid(price bigint, percent int default 30, owns boolean default false)
returns jsonb language sql as $$
  select jsonb_build_object('not_paid', true, 'price_cents', price, 'tax_basis_points', 1000,
    'agreed_percent', percent, 'agreed_shares_tax', false, 'tech_owns', owns,
    'parts', jsonb_build_array(jsonb_build_object('name', 'Lock', 'quantity', 1, 'cost_cents', 1000, 'paid_by', 'business')))
$$;
create function pg_temp.close(n text, money jsonb) returns jsonb language sql as $$
  select jobs.close_job(pg_temp.id('shop'), pg_temp.id(n), 'done', money, null)
$$;
-- 30% of the amount after the $10 part; Ann has the money, so she owes the rest and the tax.
create function pg_temp.pay(n text, amount bigint, tech bigint, percent int default 30) returns jsonb language sql as $$
  select jobs.mark_paid(pg_temp.id('shop'), pg_temp.id(n), jsonb_build_object(
    'amount_cents', amount, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', percent,
    'tech_share_cents', tech, 'business_share_cents', amount - tech,
    'balance_change_cents', 0 - (amount - tech) - amount / 10))
$$;
create function pg_temp.moves(n text) returns bigint[] language sql security definer as $$
  select coalesce(array_agg(e.cents), '{}') from ledger.entries e where e.job_id = pg_temp.id(n)
$$;
create function pg_temp.table_row(n text) returns jsonb language sql as $$
  select i from jsonb_array_elements(jobs.jobs_table(pg_temp.id('shop'), null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, 100,
    with_unpaid => true) -> 'items') i where i ->> 'id' = pg_temp.id(n)::text
$$;

-- Close

select pg_temp.as_caller('dan');
select is(pg_temp.close('price', pg_temp.not_paid(20000)) ->> 'outcome', 'not_found',
  'Given another tech''s job, when a tech closes it as not paid, then it is not found');
select pg_temp.as_caller('ann');
select is(pg_temp.close('open', pg_temp.not_paid(20000)) ->> 'outcome', 'illegal',
  'Given a job not arrived, when its tech closes it as not paid, then it is illegal');
select is(
  (pg_temp.close('price', pg_temp.not_paid(20000)) -> 'close') - array['closed_at', 'closed_by', 'cancel_reason'],
  '{"result": "done", "money": null,
    "not_paid": {"amount_cents": 20000, "tax_basis_points": 1000, "tax_cents": 2000, "total_cents": 22000}}',
  'Given an arrived job, when its tech closes it as not paid with a price, then it is done, has no money and says what is owed');
select is(pg_temp.moves('price'), '{}', 'Given a job closed as not paid, then no ledger row is written');
select is(
  pg_temp.close('none', pg_temp.not_paid(null)) -> 'close' -> 'not_paid',
  '{"amount_cents": null, "tax_basis_points": 1000, "tax_cents": null, "total_cents": null}',
  'Given no price, when it is closed as not paid, then what is owed is null');
select is(pg_temp.close('price', pg_temp.not_paid(20000)) ->> 'outcome', 'illegal',
  'Given a job closed as not paid, when it is closed again, then it is illegal');
select ok(pg_temp.fails_with(
  $$select pg_temp.close('invoiced', pg_temp.not_paid(20000) || '{"amount_cents": 20000, "tax_cents": 2000,
    "payment_method": "cash", "paid_to": "tech", "tech_percent": 30, "tech_share_cents": 6000,
    "business_share_cents": 14000}')$$, '22023'),
  'Given money and not paid together, when a job is closed, then the database refuses');
select is(pg_temp.close('invoiced', pg_temp.not_paid(20000)) ->> 'outcome', 'closed', 'A third one closes');
select pg_temp.as_caller('olive');
select is(pg_temp.close('own', pg_temp.not_paid(5000, 0, true)) ->> 'outcome', 'closed', 'An owner closes their own');
select is(pg_temp.close('paid', '{"amount_cents": 7000, "payment_method": "card", "paid_to": "business",
  "tech_percent": 30, "tech_share_cents": 2100, "business_share_cents": 4900, "balance_change_cents": 2100}')
  -> 'close' -> 'not_paid', 'null', 'Given a job closed as paid, then it is not under not paid');

select pg_temp.as_owner();
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points, subtotal_cents,
                                tax_cents, total_cents, business_name, sent_at, created_by, paid_at, paid_by, payment_method)
  values (pg_temp.id('paid inv'), pg_temp.id('shop'), pg_temp.id('billed'), 1000, 1, 'paid', 0, 9000, 0, 9000,
          'Key Pro', now(), pg_temp.id('olive'), now(), pg_temp.id('olive'), 'card');
select pg_temp.as_caller('olive');
select is(pg_temp.close('billed', pg_temp.not_paid(9000)) ->> 'outcome', 'invoice_paid',
  'Given a job whose invoice is paid, when it is closed as not paid, then it is refused');

-- Lists and numbers

select is(
  (select jsonb_agg(i ->> 'id' order by i ->> 'id') from jsonb_array_elements(jobs.search_jobs(pg_temp.id('shop'),
     null, null, null, null, null, null, null, null, null, null, null, null, 50, only_unpaid => true) -> 'items') i),
  (select jsonb_agg(pg_temp.id(n)::text order by pg_temp.id(n)::text) from unnest(array['price', 'none', 'invoiced', 'own']) n),
  'Given jobs closed as not paid and one paid, when only unpaid jobs are searched, then only the not paid are there');
select is(
  array[pg_temp.table_row('price') ->> 'needs_you', pg_temp.table_row('none') ->> 'needs_you',
        pg_temp.table_row('paid') ->> 'needs_you'],
  array['unpaid', 'unpaid', null], 'Given the Jobs table, then not paid jobs need you as unpaid, one with no price too');
select is(
  jobs.jobs_table(pg_temp.id('shop'), null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, 100, with_unpaid => true) -> 'totals',
  -- 22000 twice and 5500; 7000 is paid.
  '{"jobs": 7, "paid_cents": 7000, "unpaid_cents": 49500, "still_to_do_cents": 0}',
  'Given the Jobs table, then its unpaid total has what not paid jobs owe with tax, and paid only the paid one');
select is(
  jobs.jobs_table(pg_temp.id('shop'), null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, 100) -> 'totals' ->> 'paid_cents',
  '7000', 'Given an app that doesn''t know unpaid, then a not paid job is not counted as paid');
select is(
  (select jsonb_agg(x order by x) from jsonb_array_elements_text(jobs.board(pg_temp.id('shop')) -> 'owed_jobs') x),
  (select jsonb_agg(pg_temp.id(n)::text order by pg_temp.id(n)::text) from unnest(array['price', 'none', 'invoiced', 'own']) n),
  'Given jobs closed today as not paid, then Today has them as owed');
select is(jobs.board(pg_temp.id('shop')) ->> 'revenue_cents', '7000', 'and what was paid today leaves them out');
select is(jobs.job_detail(pg_temp.id('shop'), pg_temp.id('price')) -> 'job' -> 'not_paid' ->> 'total_cents', '22000',
  'Given a not paid job, when its page is read, then it says what is owed');
select is(jobs.correction_peek(pg_temp.id('shop'), pg_temp.id('price')) ->> 'outcome', 'illegal',
  'Given a not paid job, then its amount can''t be corrected');
select is(messaging.ask_receipt(pg_temp.id('shop'), pg_temp.id('price'), 'grace@example.com') ->> 'outcome', 'illegal',
  'Given a not paid job, then no receipt can be sent');
select pg_temp.as_owner();
select is(
  array[(select count(*) from jobs.done_in(pg_temp.id('shop'), now() - interval '1 day', now() + interval '1 day')),
        (select sum(m.jobs_done) from analytics.monthly_stats m where m.business_id = pg_temp.id('shop')),
        (select count(*) from jobs.closed_by_tech_in(pg_temp.id('shop'), pg_temp.id('ann'), now() - interval '1 day',
                                                     now() + interval '1 day'))],
  array[1, 1, 1]::bigint[], 'Given one paid job and four not paid, then the reports count the paid one');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('olive'))::text, true);
select is(jobs.unpaid_waiting(pg_temp.id('shop'), now() + interval '9 days'),
  '{"invoices": 4, "total_cents": 49500}',
  'Given jobs closed as not paid more than 7 days ago, then Today''s line counts them');

select is(
  analytics.money_to_act_on(pg_temp.id('shop'), 5) -> 'unpaid_days', '[{"days": 0, "invoices": 4, "total_cents": 49500}]',
  'and Insights counts them from the day of the close');
select is(ledger.own_done_job(pg_temp.id('shop'), pg_temp.id('own')) ->> 'outcome', 'illegal',
  'Given a not paid job, when its tech asks about its line, then it is illegal: it has none');

-- Who leaves: Ann as an outside tech, whose share is still to come.
select pg_temp.as_owner();
insert into identity.outside_techs (business_id, user_id, name, phone, tech_percent)
  values (pg_temp.id('shop'), pg_temp.id('ann'), 'Ann', '+15559330002', 30);
select pg_temp.as_caller('olive');
select is(identity.remove_outside_tech(pg_temp.id('shop'), pg_temp.id('ann')) ->> 'outcome', 'has_open_job',
  'Given an outside tech with a not paid job, when they are removed, then it is refused as with an open job');

-- Mark paid

select pg_temp.as_owner();
delete from identity.outside_techs where user_id = pg_temp.id('ann');
update identity.memberships set tech_percent = 50 where user_id = pg_temp.id('ann');
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points, subtotal_cents,
                                tax_cents, total_cents, business_name, sent_at, created_by)
  values (pg_temp.id('inv'), pg_temp.id('shop'), pg_temp.id('invoiced'), 1001, 1, 'sent', 1000, 30000, 3000, 33000,
          'Key Pro', now(), pg_temp.id('olive'));
select pg_temp.as_caller('dan');
select is(pg_temp.pay('price', 20000, 5700) ->> 'outcome', 'not_found',
  'Given another tech''s not paid job, when a tech marks it paid, then it is not found');
select pg_temp.as_caller('ann');
select ok(pg_temp.fails_with($$select pg_temp.pay('price', 20000, 9500, 50)$$, '22023'),
  'Given the percent changed after the close, when the new one is sent, then the database refuses');
select is(
  (pg_temp.pay('price', 20000, 5700) -> 'close' -> 'money') - 'parts',
  '{"amount_cents": 20000, "tax_basis_points": 1000, "tax_cents": 2000, "parts_cents": 1000, "payment_method": "cash",
    "paid_to": "tech", "tech_percent": 30, "tech_share_cents": 5700, "business_share_cents": 14300,
    "balance_change_cents": -16300, "customer_lines": null}',
  'Given a not paid job, when its tech marks it paid, then it has the money of the close it would have been');
select is(pg_temp.moves('price'), '{-16300}', 'and one ledger move');
select is(pg_temp.pay('price', 20000, 5700) ->> 'outcome', 'illegal', 'Given a paid job, when it is marked paid, then it is illegal');
select is(pg_temp.pay('none', 11000, 3000) ->> 'outcome', 'closed',
  'Given a job closed with no price, when it is marked paid with one, then it is paid');
select pg_temp.as_caller('olive');
select is(
  jobs.jobs_table(pg_temp.id('shop'), null, null, null, null, null, null, null, null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, 100, with_unpaid => true) -> 'totals' ->> 'unpaid_cents',
  '38500', 'Given a not paid job with a sent invoice, then what is owed is the invoice''s total, once');
select is(
  (select jsonb_build_object('all', a -> 'counts' -> 'customers', 'owe', a -> 'totals' -> 'customers_owe_cents',
            'jobs', (select jsonb_object_agg(j ->> 'cents', jsonb_build_array(
                       j -> 'invoice' ->> 'number', j -> 'not_paid' ->> 'amount_cents'))
                       from jsonb_array_elements(a -> 'groups' -> 0 -> 'jobs') j))
     from ledger.jobs_to_settle(pg_temp.id('shop'), 50) a),
  '{"all": 2, "owe": 38500, "jobs": {"33000": ["1001", "30000"], "5500": [null, "5000"]}}',
  'Given jobs closed as not paid, then Jobs to settle has each once under customers, with its invoice when one was sent');
select is(
  jobs.job_detail(pg_temp.id('shop'), pg_temp.id('invoiced')) -> 'job' -> 'not_paid',
  '{"amount_cents": 30000, "tax_basis_points": 1000, "tax_cents": 3000, "total_cents": 33000}',
  'Given an invoice sent after the close at another price, then what is owed is the price of the invoice');
select pg_temp.as_owner();
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('books'), pg_temp.id('shop'), 'books', 'Books');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('shop'), pg_temp.id('books'), k from unnest(array['balance.view_all', 'job.close']) k;
update identity.memberships set role_id = pg_temp.id('books') where user_id = pg_temp.id('dan');
select pg_temp.as_caller('dan');
select is(
  (select jsonb_agg(distinct j -> 'not_paid' -> 'tax_cents')
     from jsonb_array_elements(ledger.jobs_to_settle(pg_temp.id('shop'), 50) -> 'groups' -> 0 -> 'jobs') j),
  '[null]', 'Given someone who may not see jobs'' tax, then Jobs to settle hides it on not paid jobs too');
select pg_temp.as_caller('olive');
select is(documents.pay_invoice(pg_temp.id('shop'), pg_temp.id('inv'), 'cash') ->> 'outcome', 'job_not_paid',
  'Given a job closed as not paid, when its invoice is marked paid, then it is refused');
select is(pg_temp.pay('invoiced', 30000, 8700) ->> 'outcome', 'closed', 'and marking the job paid works');
select pg_temp.as_owner();
select is((select i.status || ' ' || i.payment_method from documents.invoices i where i.id = pg_temp.id('inv')), 'paid cash',
  'Given a not paid job with a sent invoice, when the job is marked paid, then the invoice is paid the same way');
select ok(pg_temp.fails_with(format($$update jobs.jobs set paid_to = 'business' where id = %L$$, pg_temp.id('price')), '55000')
  and pg_temp.fails_with(format($$update jobs.jobs set amount_cents = 1 where id = %L$$, pg_temp.id('own')), '55000'),
  'Given a paid and a not paid job, when their money is changed past Mark paid, then the database refuses');
select is(
  (select sum(m.jobs_done) from analytics.monthly_stats m where m.business_id = pg_temp.id('shop')), 4::bigint,
  'Given three jobs marked paid, then the month counts them');
select is((select count(*) from jobs.unpaid_closes where business_id = pg_temp.id('shop') and paid_by = pg_temp.id('ann')),
  2::bigint, 'and who marked each is kept');

select * from finish();
rollback;
