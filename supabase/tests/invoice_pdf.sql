-- B410 acceptance in the database: the frozen PDF facts, the queued email item and Storage.
-- Specs: agent-os/specs/2026-12-22-2107-invoice-pdf-email, 2026-12-23-0033-invoice-email-address-cap
-- The route, queue and cleanup lines are in apps/api/src/modules/documents/adapters/storage/invoice-files.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000410' || tag)::uuid
$$;
create function pg_temp.a() returns uuid language sql as $$ select pg_temp.id('00a') $$;
create function pg_temp.job(n int) returns uuid language sql as $$ select pg_temp.id('c' || lpad(n::text, 2, '0')) $$;
create function pg_temp.inv(n int) returns uuid language sql as $$ select pg_temp.id('f' || lpad(n::text, 2, '0')) $$;

-- Fixtures, written as the database owner. Ann owns business A in Chicago.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('a00'), '+15550041000', now());
insert into identity.users (id, phone, name) values (pg_temp.id('a00'), '+15550041000', 'Ann');
insert into identity.businesses (id, name, phone, time_zone, address_street, address_city,
                                 address_region, address_postal_code, address_country) values
  (pg_temp.a(), 'Key Pro', '+15550041099', 'America/Chicago', '9 Oak St', 'Austin', 'TX', '78701', 'US');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.id('a00'), pg_temp.id('ad0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.a(), 'rekey', 'Rekey', 'key', 60);
-- Carla has an email, Dot has none.
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.a(), '+15551410001', 'Carla', 'carla@example.com', '1 Main St', 1),
  (pg_temp.id('d02'), pg_temp.a(), '+15551410002', 'Dot', null, '2 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.job(n), pg_temp.a(), pg_temp.id(case when n = 3 then 'd02' else 'd01' end),
         pg_temp.id('e00'), '1 Main St', pg_temp.id('a00')
    from generate_series(1, 6) n;

-- A draft with one line (2 x 4500, tax 825).
create function pg_temp.seed(n int) returns void language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.inv(n), pg_temp.a(), pg_temp.job(n), 1000 + n, 1, 'draft', 825, 9000, 743, 9743,
          pg_temp.id('a00'));
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.a(), pg_temp.inv(n), 1, 'Rekey cylinder', 2, 4500, 9000);
end
$$;
select pg_temp.seed(n) from generate_series(1, 6) n;
-- 1 went out at 02:00 UTC before this shipped (no issued_on, not asked to be emailed). Its address
-- has capitals: only a direct write can, customers.email is lower case.
update documents.invoices
   set status = 'sent', sent_at = '2026-12-22 02:00:00+00', business_name = 'Key Pro',
       business_phone = '+15550041099',
       business_address = '{"street": "9 Oak St", "unit": null, "city": "Austin", "region": "TX", "postal_code": "78701", "country": "US"}',
       customer_name = 'Carla', job_address = '1 Main St', sent_to = 'Carla@Example.com'
 where id = pg_temp.inv(1);

-- One value as text, or the SQLSTATE when the statement fails, so each line fails on its own.
create function pg_temp.q(stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  execute stmt into result;
  return result;
exception when others then
  return sqlstate;
end
$$;
-- 'ok' when the statement runs, else its SQLSTATE. A statement run as `r` is rolled back to it.
create function pg_temp.try_as(r text, person uuid, stmt text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when person is null then ''
         else json_build_object('sub', person, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', r);
  execute stmt;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return 'ok';
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;
grant usage on schema extensions to jovi_api, authenticated, anon;

-- As the API for this person.
create function pg_temp.api(person uuid, stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  set local role jovi_api;
  result := pg_temp.q(stmt);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
end
$$;
create function pg_temp.ann(stmt text) returns text language sql as $$
  select pg_temp.api(pg_temp.id('a00'), stmt)
$$;
create function pg_temp.send(n int) returns text language sql as $$
  select pg_temp.ann(format('select documents.send_invoice(%L, %L, null::text) ->> ''outcome''',
                            pg_temp.a(), pg_temp.inv(n)))
$$;
-- With no caller, as the queue handler reads it.
create function pg_temp.facts(n int) returns text language sql as $$
  select pg_temp.q(format('select documents.invoice_to_email(%L, %L)::text', pg_temp.a(), pg_temp.inv(n)))
$$;

-- Send

create temp table refused_send on commit drop as select pg_temp.send(3) as outcome;
create temp table good_send on commit drop as select pg_temp.send(2) as outcome;
select is(
  array[
    (select outcome from refused_send), (select outcome from good_send),
    pg_temp.q(format($q$select (issued_on is not null and email_asked_at is not null)::text
                          from documents.invoices where id = %L$q$, pg_temp.inv(2))),
    pg_temp.q($q$select string_agg(concat_ws(' ', q.kind, q.payload ->> 'invoiceId',
                         (q.payload ->> 'emailId')::uuid is not null, q.payload ->> 'paid',
                         (select string_agg(k, ',' order by k) from jsonb_object_keys(q.payload) k),
                         coalesce(q.requested_by::text, 'no requester'),
                         q.created_at = now()), ';')
                    from platform.queue q where q.business_id = pg_temp.a()$q$)],
  array['no_customer_email', 'sent', 'true',
        format('documents.email_invoice %s t false emailId,invoiceId,logoId,paid no requester t', pg_temp.inv(2))],
  'Given a draft, when it is sent, then issued_on and email_asked_at are set and one documents.email_invoice item with {invoiceId, emailId, paid, logoId} and no requested_by is queued in the same transaction; a refused send queues nothing'
);

-- PDF facts

create temp table facts_before on commit drop as select pg_temp.facts(2) as facts;
update identity.businesses
   set name = 'New Name', phone = '+15550041098', address_street = '2 Pine St',
       time_zone = 'Pacific/Kiritimati'
 where id = pg_temp.a();
update customers.customers set name = 'Carla Married', email = 'new@example.com', phone = '+15551410009',
       last_address = '3 Elm St'
 where id = pg_temp.id('d01');
update jobs.jobs set address = '3 Elm St' where id = pg_temp.job(2);
select is(
  array[(select (facts like '%Carla%' and facts like '%Key Pro%')::text from facts_before),
        (pg_temp.facts(2) = (select facts from facts_before))::text],
  array['true', 'true'],
  'Given a sent invoice, when the business''s name, address or time zone or the customer''s details change, then invoice_to_email answers the same PDF facts as before'
);

-- The clock can't be set, so the zone is picked so that the local day is not the UTC day now.
-- Row 1 is the 02:00 UTC send in Chicago itself.
create temp table zone on commit drop as
  select case when extract(hour from now() at time zone 'UTC') < 12 then 'Etc/GMT+12'
              else 'Pacific/Kiritimati' end as name;
update identity.businesses set time_zone = (select name from zone) where id = pg_temp.a();
create temp table zoned_send on commit drop as select pg_temp.send(4) as outcome;
update identity.businesses set time_zone = 'America/Chicago' where id = pg_temp.a();
select is(
  array[
    pg_temp.q(format($q$select (issued_on = (sent_at at time zone %L)::date
                                and issued_on <> (sent_at at time zone 'UTC')::date)::text
                          from documents.invoices where id = %L$q$,
                     (select name from zone), pg_temp.inv(4))),
    (pg_temp.facts(1) like '%2026-12-21%')::text],
  array['true', 'true'],
  'Given an invoice sent at 02:00 UTC by a business in Chicago, when it is sent, then issued_on is the Chicago day, one before the UTC day'
);

-- Trigger

select is(
  array[
    pg_temp.try_as('postgres', null, format('update documents.invoices set issued_on = ''2020-01-01'' where id = %L', pg_temp.inv(1))),
    pg_temp.try_as('postgres', null, format('update documents.invoices set email_asked_at = now() where id = %L', pg_temp.inv(1)))],
  array['23514', 'ok'],
  'Given a direct write to a sent invoice, when it changes issued_on, then the trigger refuses it; email_asked_at may change'
);

-- Audit

-- A time in the past, so the resend's now() is a change.
do $$
begin
  execute format('update documents.invoices set email_asked_at = now() - interval ''1 day'' where id = %L',
                 pg_temp.inv(2));
exception when undefined_column then
  null;
end
$$;
create temp table audit_before on commit drop as select id from audit.log;
create temp table resent on commit drop as
  select pg_temp.ann(format('select documents.resend_invoice(%L, %L) ->> ''outcome''',
                            pg_temp.a(), pg_temp.inv(2))) as outcome;
select is(
  (select array_agg(distinct l.actor_user_id::text)
     from audit.log l
    where l.id not in (select id from audit_before)
      and l.table_name = 'documents.invoices' and l.row_id = pg_temp.inv(2)),
  array[pg_temp.id('a00')::text],
  'Given a resend, when it is saved, then audit.log has the row with who asked'
);

-- Permissions

create function pg_temp.calls(r text, person uuid) returns text[] language sql as $$
  select array[
    pg_temp.try_as(r, person, format('select documents.invoice_to_email(%L, %L)', pg_temp.a(), pg_temp.inv(2))),
    pg_temp.try_as(r, person, format('select documents.resend_invoice(%L, %L)', pg_temp.a(), pg_temp.inv(2))),
    pg_temp.try_as(r, person, format('select documents.invoice_pdf(%L, %L)', pg_temp.a(), pg_temp.inv(2)))]
$$;
select is(
  array[pg_temp.try_as('jovi_api', pg_temp.id('a00'),
                       format('select documents.invoice_to_email(%L, %L)', pg_temp.a(), pg_temp.inv(2))),
        pg_temp.try_as('jovi_api', null,
                       format('select documents.invoice_to_email(%L, %L)', pg_temp.a(), pg_temp.inv(2)))]
    || pg_temp.calls('authenticated', pg_temp.id('a00')) || pg_temp.calls('anon', null)
    || pg_temp.calls('service_role', null),
  array['42501', 'ok'] || array_fill('42501'::text, array[9]),
  'Given a call with a person''s claims, when invoice_to_email runs, then it is refused with 42501; authenticated, anon and service_role may not run it, resend_invoice or invoice_pdf'
);

-- Storage

create function pg_temp.path() returns text language sql as $$
  select pg_temp.a() || '/' || pg_temp.inv(2)
$$;
insert into storage.objects (bucket_id, name)
  select 'invoices', pg_temp.path() || '.pdf'
   where exists (select 1 from storage.buckets where id = 'invoices');
create function pg_temp.ann_writes(stmt text) returns text language sql as $$
  select pg_temp.try_as('authenticated', pg_temp.id('a00'), stmt)
$$;
create temp table writes on commit drop as select
  pg_temp.ann_writes(format('insert into storage.objects (bucket_id, name) values (''invoices'', %L)',
                            pg_temp.path() || '-new.pdf')) as inserted,
  pg_temp.ann_writes('update storage.objects set name = name || ''x'' where bucket_id = ''invoices''') as updated,
  pg_temp.ann_writes('delete from storage.objects where bucket_id = ''invoices''') as deleted;
select is(
  array[
    (select concat_ws(' ', public, file_size_limit, array_to_string(allowed_mime_types, ','))
       from storage.buckets where id = 'invoices'),
    (select inserted from writes),
    (select count(*)::text from storage.objects
      where bucket_id = 'invoices' and name = pg_temp.path() || '.pdf')],
  array['f 1048576 application/pdf', '42501', '1'],
  'Given a signed-in person, when they upload, replace or delete a file in `invoices`, then Storage RLS refuses'
);

create function pg_temp.may(name text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
  set local role authenticated;
  result := pg_temp.q(format('select documents.may_read_invoice(''invoices'', %L)::text', name));
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
end
$$;
select is(
  array[pg_temp.may(pg_temp.path() || '.pdf'),
        pg_temp.may(pg_temp.path()), pg_temp.may(pg_temp.path() || '.png'),
        pg_temp.may(pg_temp.path() || '.pdf/x'), pg_temp.may('x/y.pdf'), pg_temp.may(''),
        pg_temp.may('../' || pg_temp.inv(2) || '.pdf'), pg_temp.may(repeat('-', 36) || '/' || repeat('-', 36) || '.pdf')],
  array['true'] || array_fill('false'::text, array[7]),
  'Given a name that is not `<uuid>/<uuid>.pdf`, when the Storage policy checks it, then it answers false without an error'
);

-- The inbox a sent invoice went to, as a hash (B455)

-- In A, Tom works job 2, Tim another job, and Hal may not close jobs. Bob owns business B.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id('a0' || n), '+1555004100' || n, now() from generate_series(1, 4) n;
insert into identity.users (id, phone, name)
  select pg_temp.id('a0' || n), '+1555004100' || n, (array['Tom', 'Tim', 'Hal', 'Bob'])[n]
    from generate_series(1, 4) n;
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('00b'), 'Lock Co', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad1'), pg_temp.a(), 'tech', 'Tech'),
  (pg_temp.id('ad2'), pg_temp.a(), 'helper', 'Helper'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all values (pg_temp.a(), pg_temp.id('ad1'), 'job.close'), (pg_temp.a(), pg_temp.id('ad2'), 'job.view_all');
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.id('a01'), pg_temp.id('ad1')), (pg_temp.a(), pg_temp.id('a02'), pg_temp.id('ad1')),
  (pg_temp.a(), pg_temp.id('a03'), pg_temp.id('ad2')), (pg_temp.id('00b'), pg_temp.id('a04'), pg_temp.id('bd0'));
update jobs.jobs set tech_id = pg_temp.id('a01') where id = pg_temp.job(2);
update jobs.jobs set tech_id = pg_temp.id('a02') where id = pg_temp.job(4);

create function pg_temp.inbox(person text, n int, business text default '00a') returns text
language sql as $$
  select pg_temp.api(pg_temp.id(person), format('select documents.invoice_inbox(%L, %L)',
                                                pg_temp.id(business), pg_temp.inv(n)))
$$;
create function pg_temp.hash_of(email text) returns text language sql as $$
  select encode(sha256(convert_to(email, 'UTF8')), 'hex')
$$;
-- The customer's email changed after the send (above), so this is the frozen address. Invoice 1 has
-- it with capitals and must hash the same.
select is(
  array[pg_temp.inbox('a00', 2), pg_temp.inbox('a01', 2), pg_temp.inbox('a00', 1)],
  array_fill(pg_temp.hash_of('carla@example.com'), array[3]),
  'Given a sent invoice, when the owner or the job''s own tech asks for `documents.invoice_inbox`, then both get the same hash and never the address'
);

select is(
  array[pg_temp.inbox('a02', 2), pg_temp.inbox('a04', 2), pg_temp.inbox('a04', 2, '00b'), pg_temp.inbox('a03', 2)],
  array[null, null, null, '42501'],
  'Given a tech of another job or an owner of another business, when they ask for it, then they get null; a member without job.close is refused with 42501'
);

-- Invoice 5 is a draft. Erin's 7 is sent, then she is erased (canceled: an erase needs no open job).
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('d03'), pg_temp.a(), '+15551410003', 'Erin', 'erin@example.com', '4 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.job(7), pg_temp.a(), pg_temp.id('d03'), pg_temp.id('e00'), '4 Main St', pg_temp.id('a00'));
select pg_temp.seed(7);
create temp table erin on commit drop as select pg_temp.send(7) as sent;
alter table erin add column before text, add column erased text;
update erin set before = pg_temp.inbox('a00', 7);
update jobs.jobs set status = 'canceled' where id = pg_temp.job(7);
update erin set erased = pg_temp.ann(format('select customers.erase(%L, %L) ->> ''outcome''',
                                            pg_temp.a(), pg_temp.id('d03')));
select is(
  (select array[sent, before, erased, pg_temp.inbox('a00', 7), pg_temp.inbox('a00', 5)] from erin),
  array['sent', pg_temp.hash_of('erin@example.com'), 'erased', null, null],
  'Given a draft or an erased customer''s invoice, when it is asked for, then it answers null'
);

create function pg_temp.may_ask(r text, person uuid) returns text language sql as $$
  select pg_temp.try_as(r, person, format('select documents.invoice_inbox(%L, %L)', pg_temp.a(), pg_temp.inv(2)))
$$;
select is(
  array[pg_temp.may_ask('jovi_api', pg_temp.id('a00')), pg_temp.may_ask('authenticated', pg_temp.id('a00')),
        pg_temp.may_ask('anon', null), pg_temp.may_ask('service_role', null)],
  array['ok', '42501', '42501', '42501'],
  'Given authenticated, anon or service_role, when they run it, then it is refused with 42501'
);

-- A closed business

update identity.businesses set deleted_at = now() where id = pg_temp.a();
select is(
  pg_temp.facts(2)::jsonb,
  '{"outcome": "skipped", "reason": "not_found"}'::jsonb,
  'Given a closed business, when invoice_to_email runs, then it is skipped with not_found, as the receipt is'
);

select * from finish();
rollback;
