-- B126 acceptance "Event", "Receipt page" and "Permissions" (database side): the JobDone outbox
-- row, messaging.receipt_email, messaging.receipt_page and their door functions.
-- Spec: agent-os/specs/2026-12-19-0135-receipt-email
-- The API closes jobs as jobs.close_job under the role jovi_api with the caller's claims, and
-- reads the two messaging functions with no caller (asSystem). Rows are read as the database
-- owner. Every call to a new function goes through pg_temp.answer, so one red line does not
-- stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000001260' || s)::uuid
$$;

-- Fixtures, as the database owner. Olive owns Lock Pros (address and phone); Dani Rosen and a
-- tech with no saved name are its techs. Bob owns Bob Locks (no address). Gone Locks is removed.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550126010', now()),
  (pg_temp.id('a1'), '+15550126011', now()),
  (pg_temp.id('a2'), '+15550126012', now()),
  (pg_temp.id('b0'), '+15550126020', now()),
  (pg_temp.id('c0'), '+15550126030', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550126010', 'Olive Stone'),
  (pg_temp.id('a1'), '+15550126011', 'Dani Rosen'),
  (pg_temp.id('a2'), '+15550126012', null),
  (pg_temp.id('b0'), '+15550126020', 'Bob'),
  (pg_temp.id('c0'), '+15550126030', 'Cy');
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent, address_street,
                                 address_unit, address_city, address_region, address_postal_code,
                                 address_country) values
  (pg_temp.id('0a'), 'Lock Pros', '+15125550100', 'America/Chicago', 40, '412 7th St', 'Suite 2',
   'Austin', 'TX', '78701', 'US'),
  (pg_temp.id('0b'), 'Bob Locks', '+15125550200', 'America/Chicago', 35, null, null, null, null,
   null, null),
  (pg_temp.id('0c'), 'Gone Locks', '+15125550300', 'America/Chicago', 35, '1 Old Rd', null,
   'Austin', 'TX', '78702', 'US');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner'),
  (pg_temp.id('cd'), pg_temp.id('0c'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0c'), pg_temp.id('cd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null, true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null, true),
  (pg_temp.id('0c'), pg_temp.id('c0'), pg_temp.id('cd'), null, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'lockout', 'Lockout', 'key', 30),
  (pg_temp.id('e2'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e3'), pg_temp.id('0c'), 'rekey', 'Rekey', 'key', 60);
-- Maria has an email; a customer with no name and no email; Sue unsubscribed from Lock Pros;
-- Ella is Bob's, Gus is Gone's. Nia gives her email at d4's close (her own row, so Maria's
-- email stays as saved for c1).
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551260001', 'Maria Garcia', '1 Main St', 3, 'maria@example.com'),
  (pg_temp.id('f2'), pg_temp.id('0a'), '+15551260002', null, '2 Main St', 1, null),
  (pg_temp.id('f3'), pg_temp.id('0a'), '+15551260003', 'Sue', '3 Main St', 1, 'sue@example.com'),
  (pg_temp.id('f4'), pg_temp.id('0b'), '+15551260004', 'Ella', '9 Elm St', 1, 'ella@example.com'),
  (pg_temp.id('f5'), pg_temp.id('0c'), '+15551260005', 'Gus', '1 Old Rd', 1, 'gus@example.com'),
  (pg_temp.id('f6'), pg_temp.id('0a'), '+15551260006', 'Nia', '6 Main St', 1, null);

-- Lock Pros jobs, arrived, Dani's for Maria unless named: c3 the nameless tech's for the nameless
-- customer, c4 Sue's, c6 stays arrived. d1 is new (an illegal close). b1 is Bob's, 91 Gone's.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  select pg_temp.id(n), pg_temp.id('0a'),
         case n when 'c3' then pg_temp.id('f2') when 'c4' then pg_temp.id('f3')
                when 'd4' then pg_temp.id('f6') else pg_temp.id('f1') end,
         pg_temp.id('e1'), '1 Main St', pg_temp.id('a0'), 'arrived',
         case n when 'c3' then pg_temp.id('a2') else pg_temp.id('a1') end
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'd2', 'd3', 'd4',
                      'd5', 'd6', 'd7', 'd8']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  (pg_temp.id('d1'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
   pg_temp.id('a0'), 'new', null),
  (pg_temp.id('b1'), pg_temp.id('0b'), pg_temp.id('f4'), pg_temp.id('e2'), '9 Elm St',
   pg_temp.id('b0'), 'arrived', pg_temp.id('b0')),
  (pg_temp.id('91'), pg_temp.id('0c'), pg_temp.id('f5'), pg_temp.id('e3'), '1 Old Rd',
   pg_temp.id('c0'), 'arrived', pg_temp.id('c0'));
-- Names, an address and a job type with < > & " (escaped by the API, kept as is here).
update customers.customers set name = 'Ana <b>&amp;</b> "Bo"' where id = pg_temp.id('f3');

grant usage on schema extensions to jovi_api, authenticated, anon;

-- Runs as the API for one caller (null: no caller, like asSystem).
create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute 'set local role jovi_api';
end
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too).
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- Money as the API sends it for a $370.00 job at 40%, with one part the tech paid for.
create function pg_temp.money(method text default 'cash', amount bigint default 37000)
returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', amount,
    'parts', jsonb_build_array(jsonb_build_object('name', 'Kwikset cylinder', 'quantity', 1,
                                                  'cost_cents', 4500, 'paid_by', 'tech')),
    'payment_method', method,
    'paid_to', case method when 'cash' then 'tech' else 'business' end,
    'tech_percent', 40, 'tech_share_cents', amount * 40 / 100,
    'business_share_cents', amount - amount * 40 / 100,
    'balance_change_cents', case method when 'cash' then 0 - (amount - amount * 40 / 100)
                                        else amount * 40 / 100 end)
$$;

-- Closes a job done (or customer canceled) as the current caller.
create function pg_temp.done(n text, method text default 'cash', business text default '0a')
returns jsonb language sql as $$
  select jobs.close_job(pg_temp.id(business), pg_temp.id(n), 'done', pg_temp.money(method), null)
$$;
create function pg_temp.cancel(n text) returns jsonb language sql as $$
  select jobs.close_job(pg_temp.id('0a'), pg_temp.id(n), 'customer_canceled', null, 'No one home')
$$;

-- The job's event to the status (as the database owner).
create function pg_temp.event_to(n text, status text) returns uuid language sql as $$
  select e.id from jobs.job_events e where e.job_id = pg_temp.id(n) and e.to_status = status
$$;

-- JobDone outbox rows of a job (as the database owner).
create function pg_temp.done_rows(n text) returns bigint language sql as $$
  select count(*) from platform.outbox
   where name = 'JobDone' and payload ->> 'jobId' = pg_temp.id(n)::text
$$;

create function pg_temp.closed_at(n text) returns jsonb language sql as $$
  select to_jsonb(j.closed_at) from jobs.jobs j where j.id = pg_temp.id(n)
$$;

create function pg_temp.number_of(n text) returns integer language sql as $$
  select j.number from jobs.jobs j where j.id = pg_temp.id(n)
$$;

-- messaging.receipt_email for (business, job, event), as the API with no caller.
create function pg_temp.email(business text, n text, event uuid) returns jsonb language sql as $$
  select pg_temp.answer(format('select messaging.receipt_email(%L, %L, %L)',
                               pg_temp.id(business), pg_temp.id(n), event))
$$;

-- messaging.receipt_page for (business, job), as the API with no caller.
create function pg_temp.page(business text, n text) returns jsonb language sql as $$
  select pg_temp.answer(format('select messaging.receipt_page(%L, %L)',
                               pg_temp.id(business), pg_temp.id(n)))
$$;

-- Event

create temp table outbox_before on commit drop as select id from platform.outbox;
select pg_temp.as_api(pg_temp.id('a1'));
create temp table c1_close on commit drop as select pg_temp.done('c1') as answer;
reset role;
select is(
  (select jsonb_build_object(
     'closed', (select answer ->> 'outcome' from c1_close),
     'rows', (select jsonb_agg(jsonb_build_object('name', o.name, 'business', o.business_id,
                                                  'payload', o.payload))
                from platform.outbox o
               where o.id not in (select id from outbox_before) and o.name = 'JobDone'))),
  jsonb_build_object(
    'closed', 'closed',
    'rows', jsonb_build_array(jsonb_build_object(
      'name', 'JobDone', 'business', pg_temp.id('0a'),
      'payload', jsonb_build_object('jobId', pg_temp.id('c1'),
                                    'eventId', pg_temp.event_to('c1', 'done'))))),
  'Given an arrived job, when it is closed done, then one JobDone outbox row is written with the job''s business and payload {jobId, eventId} of the done job event, and nothing else'
);

select pg_temp.as_api(pg_temp.id('a1'));
create temp table c5_cancel on commit drop as select pg_temp.cancel('c5') as answer;
reset role;
select is(
  (select answer ->> 'outcome' from c5_cancel) || '/' || pg_temp.done_rows('c5'),
  'closed/0',
  'Given a job, when it is closed as customer canceled, then no JobDone row is written'
);

create temp table outbox_before_fail on commit drop as select id from platform.outbox;
select pg_temp.as_api(pg_temp.id('a0'));
create temp table failed_closes on commit drop as select pg_temp.done('d1') ->> 'outcome' as outcome;
insert into failed_closes select pg_temp.done('b1') ->> 'outcome';
reset role;
select is(
  (select jsonb_build_object(
     'outcomes', (select jsonb_agg(outcome) from failed_closes),
     'new_rows', (select count(*) from platform.outbox
                   where name = 'JobDone' and id not in (select id from outbox_before_fail)))),
  '{"outcomes": ["illegal", "not_found"], "new_rows": 0}'::jsonb,
  'Given a close that fails (illegal, not_found or parts not confirmed), when it returns, then no JobDone row is written'
);

-- d4: Dani closes it done and saves the email the customer gave at close, in one transaction
-- (the API runs jobs.save_customer_email in the close's transaction, B124).
select pg_temp.as_api(pg_temp.id('a1'));
select pg_temp.done('d4') ->> 'outcome' as d4_closed;
select jobs.save_customer_email(pg_temp.id('0a'), pg_temp.id('d4'), 'nia@example.com') ->> 'outcome'
  as d4_email;
reset role;
select is(
  pg_temp.email('0a', 'd4', pg_temp.event_to('d4', 'done')) ->> 'to',
  'nia@example.com',
  'Given a done close with customerEmail, when JobDone is delivered, then the email saved by that close is the one used'
);

-- Email facts

-- The rest of the closes: c2 by the owner, c3 by the nameless tech, c4 (Sue, unsubscribed),
-- c7 (deleted later), c8 (corrected later), c9 by card, d2 (8 days ago), d3 (6 days ago),
-- b1 by Bob, 91 by Cy (Gone Locks removed later).
select pg_temp.as_api(pg_temp.id('a0'));
create temp table closes on commit drop as select pg_temp.done('c2') ->> 'outcome' as outcome;
select pg_temp.as_api(pg_temp.id('a2'));
insert into closes select pg_temp.done('c3') ->> 'outcome';
select pg_temp.as_api(pg_temp.id('a1'));
insert into closes select pg_temp.done(n) ->> 'outcome'
  from unnest(array['c4', 'c7', 'c8', 'd2', 'd3']) n;
insert into closes select pg_temp.done('c9', 'card') ->> 'outcome';
insert into closes select pg_temp.done(n, m) ->> 'outcome'
  from (values ('d5', 'check'), ('d6', 'zelle'), ('d7', 'venmo')) v(n, m);
select pg_temp.done('d8') ->> 'outcome' as d8_closed;
select pg_temp.as_api(pg_temp.id('b0'));
insert into closes select pg_temp.done('b1', 'cash', '0b') ->> 'outcome';
select pg_temp.as_api(pg_temp.id('c0'));
insert into closes select pg_temp.done('91', 'cash', '0c') ->> 'outcome';
select pg_temp.as_api(null);
select messaging.unsubscribe_email(pg_temp.id('0a'), 'sue@example.com') ->> 'outcome' as unsubscribe;
-- The owner corrects c8 to $400.00 after the close (B78).
select pg_temp.as_api(pg_temp.id('a0'));
select jobs.correct_amount(pg_temp.id('0a'), pg_temp.id('c8'),
                           pg_temp.money('cash', 40000) || '{"reason": "Extra lock"}') ->> 'outcome'
  as corrected;
reset role;
select set_config('request.jwt.claims', '', true);
update jobs.jobs set deleted_at = now() where id = pg_temp.id('c7');
update identity.businesses set deleted_at = now() where id = pg_temp.id('0c');
-- Closed 8 and 6 days ago: the closed-money lock refuses a new closed_at, so triggers are off
-- for this one change (rolled back with the test).
set local session_replication_role = replica;
update jobs.jobs set closed_at = now() - interval '8 days' where id = pg_temp.id('d2');
update jobs.jobs set closed_at = now() - interval '6 days' where id = pg_temp.id('d3');
-- A done job with no close time (only by hand): the page fails closed.
update jobs.jobs set closed_at = null where id = pg_temp.id('d8');
set local session_replication_role = origin;

select is(
  pg_temp.email('0a', 'c1', pg_temp.event_to('c1', 'done')),
  jsonb_build_object('outcome', 'send', 'to', 'maria@example.com', 'name', 'Lock Pros',
                     'suppressed', false,
                     'address', '{"street": "412 7th St", "unit": "Suite 2", "city": "Austin",
                                  "region": "TX", "postal_code": "78701", "country": "US"}'::jsonb,
                     'number', pg_temp.number_of('c1'), 'title', 'Lockout', 'amountCents', 37000,
                     'closedAt', pg_temp.closed_at('c1'), 'timeZone', 'America/Chicago',
                     'logoId', null),
  'Given a customer with an email and a done job "Lockout" of $370.00 in business "Lock Pros", when messaging.receipt_email is called for the JobDone event, then it answers send with the address, the business name and postal address, not suppressed, the job number, type, amount, close time and the business''s time zone'
);

select is(
  (select jsonb_build_object('closes', (select jsonb_agg(outcome) from closes),
                             'outcome', a ->> 'outcome', 'by_owner', a - 'number' - 'closedAt')
     from pg_temp.email('0a', 'c2', pg_temp.event_to('c2', 'done')) a),
  jsonb_build_object(
    'closes', '["closed", "closed", "closed", "closed", "closed", "closed", "closed", "closed",
                "closed", "closed", "closed", "closed", "closed"]'::jsonb,
    'outcome', 'send',
    'by_owner', pg_temp.email('0a', 'c1', pg_temp.event_to('c1', 'done')) - 'number' - 'closedAt'),
  'Given the tech or the owner closed the job, when JobDone is delivered, then the same email goes (the business sends it, not the person)'
);

select is(
  pg_temp.email('0a', 'c3', pg_temp.event_to('c3', 'done')),
  '{"outcome": "skipped", "reason": "no_email"}'::jsonb,
  'Given a customer with no email, when messaging.receipt_email is called, then it answers skipped no_email'
);

select is(
  (select jsonb_build_object('outcome', a ->> 'outcome', 'to', a ->> 'to', 'suppressed', a -> 'suppressed')
     from pg_temp.email('0a', 'c4', pg_temp.event_to('c4', 'done')) a),
  '{"outcome": "send", "to": "sue@example.com", "suppressed": true}'::jsonb,
  'Given an address on the business''s unsubscribe list, when messaging.receipt_email is called, then it answers send with suppressed true (a receipt still goes)'
);

select is(
  jsonb_build_array(
    pg_temp.email('0a', 'c7', pg_temp.event_to('c7', 'done')),
    pg_temp.email('0c', '91', pg_temp.event_to('91', 'done'))),
  '[{"outcome": "skipped", "reason": "not_found"},
    {"outcome": "skipped", "reason": "not_found"}]'::jsonb,
  'Given a deleted job or a removed business, when messaging.receipt_email is called, then it answers skipped not_found'
);

select is(
  jsonb_build_array(
    pg_temp.email('0a', 'c5', pg_temp.event_to('c5', 'canceled')),
    pg_temp.email('0a', 'c6', pg_temp.event_to('c6', 'arrived'))),
  '[{"outcome": "skipped", "reason": "not_found"},
    {"outcome": "skipped", "reason": "not_found"}]'::jsonb,
  'Given a canceled job or a job not yet done, when messaging.receipt_email is called with its event, then it answers skipped not_found'
);

-- Receipt page

select is(
  pg_temp.page('0a', 'c1'),
  jsonb_build_object('outcome', 'found',
                     'business', jsonb_build_object('name', 'Lock Pros', 'phone', '+15125550100'),
                     'number', pg_temp.number_of('c1'), 'closedAt', pg_temp.closed_at('c1'),
                     'timeZone', 'America/Chicago', 'customerName', 'Maria Garcia',
                     'address', '1 Main St', 'title', 'Lockout', 'amountCents', 37000,
                     'paymentMethod', 'cash', 'techName', 'Dani Rosen', 'logoId', null),
  'Given a receipt token of a done job paid in cash, when messaging.receipt_page is called, then it answers found with the business name and phone, the job number, close time, time zone, customer and tech names, job address, type, amount and payment method, and no part, share, percent, customer phone or customer email'
);

select is(
  (select jsonb_build_object('outcome', a ->> 'outcome', 'customerName', a -> 'customerName',
                             'techName', a -> 'techName', 'title', a ->> 'title')
     from pg_temp.page('0a', 'c3') a),
  '{"outcome": "found", "customerName": null, "techName": null, "title": "Lockout"}'::jsonb,
  'Given a customer with no name (or erased) or a tech with no name, when messaging.receipt_page is called, then that name is null and the rest is there'
);

select is(
  jsonb_build_array(pg_temp.page('0a', 'c9') ->> 'paymentMethod',
                    pg_temp.page('0a', 'd5') ->> 'paymentMethod',
                    pg_temp.page('0a', 'd6') ->> 'paymentMethod',
                    pg_temp.page('0a', 'd7') ->> 'paymentMethod'),
  '["card", "check", "zelle", "venmo"]'::jsonb,
  'Given payment methods card, check, zelle and venmo, when messaging.receipt_page is called, then it answers each method'
);

select is(
  (select jsonb_build_object('page', pg_temp.page('0a', 'c8') -> 'amountCents',
                             'email', pg_temp.email('0a', 'c8', pg_temp.event_to('c8', 'done'))
                                        -> 'amountCents')),
  '{"page": 40000, "email": 40000}'::jsonb,
  'Given an owner corrected the amount after the close, when the page is shown, then it shows the new amount'
);

select is(
  pg_temp.page('0a', 'c4') ->> 'customerName',
  'Ana <b>&amp;</b> "Bo"',
  'Given names or an address with < > & ", when messaging.receipt_page is called, then they come back as saved (the API escapes them)'
);

select is(
  jsonb_build_array(pg_temp.page('0a', 'd2'), pg_temp.page('0a', 'd3') ->> 'outcome'),
  jsonb_build_array(
    jsonb_build_object('outcome', 'expired',
                       'business', jsonb_build_object('name', 'Lock Pros', 'phone', '+15125550100'),
                       'logoId', null),
    'found'),
  'Given a close more than 7 days ago, when messaging.receipt_page is called, then it answers expired with only the business name and phone (6 days ago is still found)'
);

select is(
  pg_temp.page('0a', 'd8'),
  jsonb_build_object('outcome', 'expired',
                     'business', jsonb_build_object('name', 'Lock Pros', 'phone', '+15125550100'),
                     'logoId', null),
  'Given a done job with no close time, when messaging.receipt_page is called, then it answers expired (fails closed; expiry lives in that function only)'
);

select is(
  jsonb_build_array(pg_temp.page('0a', 'c5'), pg_temp.page('0a', 'c7'), pg_temp.page('0a', 'c6'),
                    pg_temp.page('0c', '91')),
  '[{"outcome": "not_found"}, {"outcome": "not_found"}, {"outcome": "not_found"},
    {"outcome": "not_found"}]'::jsonb,
  'Given a token of a canceled, deleted or not yet done job, or of a removed business, when messaging.receipt_page is called, then it answers not_found'
);

-- Permissions

select is(
  jsonb_build_array(
    pg_temp.email('0a', 'b1', pg_temp.event_to('b1', 'done')),
    (select jsonb_build_object('outcome', a ->> 'outcome', 'address', a -> 'address')
       from pg_temp.email('0b', 'b1', pg_temp.event_to('b1', 'done')) a)),
  '[{"outcome": "skipped", "reason": "not_found"},
    {"outcome": "send", "address": null}]'::jsonb,
  'Given a JobDone of business A naming a job of business B, when it is delivered, then it answers not_found (and B''s own job, with no postal address, answers send with address null)'
);

select is(
  pg_temp.email('0a', 'c1', pg_temp.event_to('c2', 'done')),
  '{"outcome": "skipped", "reason": "not_found"}'::jsonb,
  'Given an event id of another job, when messaging.receipt_email is called, then it answers not_found'
);

select is(
  pg_temp.page('0a', 'b1'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a receipt token sealed for business A and a job of business B, when messaging.receipt_page is called, then it answers not_found'
);

select is(
  jsonb_build_object(
    'receipt_email', pg_temp.runners('messaging.receipt_email(uuid,uuid,uuid)'),
    'receipt_page', pg_temp.runners('messaging.receipt_page(uuid,uuid)'),
    'receipt_job', pg_temp.runners('jobs.receipt_job(uuid,uuid)'),
    'name_of', pg_temp.runners('customers.name_of(uuid,uuid)'),
    'business_for_receipt', pg_temp.runners('identity.business_for_receipt(uuid)'),
    'queue_receipt', pg_temp.runners('jobs.queue_receipt()')),
  '{"receipt_email": ["jovi_api"], "receipt_page": ["jovi_api"], "receipt_job": [],
    "name_of": [], "business_for_receipt": [], "queue_receipt": []}'::jsonb,
  'Given roles authenticated, anon and service_role, when they call messaging.receipt_email, messaging.receipt_page or the door functions, then they are refused; only jovi_api may call the two messaging functions'
);

select is(
  (select jsonb_agg(jsonb_build_object('name', t.tgname,
                                       'function', t.tgfoid::regprocedure::text))
     from pg_trigger t
    where t.tgrelid = 'jobs.job_events'::regclass and t.tgname = 'queue_receipt'),
  '[{"name": "queue_receipt", "function": "jobs.queue_receipt()"}]'::jsonb,
  'Given the JobDone trigger on jobs.job_events, when it is looked up, then it is queue_receipt running jobs.queue_receipt()'
);

select * from finish();
rollback;
