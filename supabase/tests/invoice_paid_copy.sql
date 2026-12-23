-- B452 acceptance in the database: what the queue item of a paid invoice carries, so a retry can make
-- the same paid copy again.
-- Spec: agent-os/specs/2026-12-23-0850-invoice-pdf-paid-logo
-- The other lines are in apps/api/src/modules/documents/adapters/storage: invoice-files.test.ts and
-- invoice-files.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000452' || tag)::uuid
$$;
create function pg_temp.a() returns uuid language sql as $$ select pg_temp.id('00a') $$;
create function pg_temp.ann() returns uuid language sql as $$ select pg_temp.id('a00') $$;
create function pg_temp.job(n int) returns uuid language sql as $$ select pg_temp.id('c' || lpad(n::text, 2, '0')) $$;
create function pg_temp.inv(n int) returns uuid language sql as $$ select pg_temp.id('f' || lpad(n::text, 2, '0')) $$;

-- Fixtures, written as the database owner. Ann owns business A, in Chicago.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.ann(), '+15550045200', now());
insert into identity.users (id, phone, name) values (pg_temp.ann(), '+15550045200', 'Ann');
insert into identity.businesses (id, name, time_zone, phone, address_street, address_city, address_region,
                                 address_postal_code, address_country) values
  (pg_temp.a(), 'Key Pro', 'America/Chicago', '+15125550100', '100 Congress Ave', 'Austin', 'TX', '78701', 'US');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.ann(), pg_temp.id('ad0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.a(), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.a(), '+15551452001', 'Carla', 'carla@example.com', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.job(n), pg_temp.a(), pg_temp.id('d01'), pg_temp.id('e00'), '1 Main St', pg_temp.ann()
    from generate_series(1, 8) n;

-- A draft with one line (2 x 4500, tax 825).
create function pg_temp.draft(n int) returns void language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.inv(n), pg_temp.a(), pg_temp.job(n), 1000 + n, 1, 'draft', 825,
          9000, 743, 9743, pg_temp.ann());
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.a(), pg_temp.inv(n), 1, 'Rekey cylinder', 2, 4500, 9000);
end
$$;
-- Sent at 20:00 on Dec 22 in Chicago, which is Dec 23 in UTC. With `went_out` it was sent as paid.
create function pg_temp.sent(n int, went_out text) returns void language plpgsql as $$
declare
  sent timestamptz := '2026-12-23 02:00:00+00';
begin
  perform pg_temp.draft(n);
  update documents.invoices
     set status = case when went_out is null then 'sent' else 'paid' end,
         sent_at = sent, issued_on = '2026-12-22', business_name = 'Key Pro',
         business_address = '{"street":"100 Congress Ave","city":"Austin","region":"TX","postal_code":"78701","country":"US"}',
         customer_name = 'Carla', job_address = '1 Main St', sent_to = 'carla@example.com',
         paid_at = case when went_out is not null then sent end,
         paid_by = case when went_out is not null then pg_temp.ann() end,
         payment_method = went_out
   where id = pg_temp.inv(n);
end
$$;
create function pg_temp.mark_paid(n int, how text, at timestamptz) returns void language sql as $$
  update documents.invoices
     set status = 'paid', paid_at = at, paid_by = pg_temp.ann(), payment_method = how
   where id = pg_temp.inv(n)
$$;
-- 1 was marked paid at 02:00 UTC on Dec 25, 2 is unpaid, 3 went out paid, 4 and 5 are drafts.
select pg_temp.sent(1, null), pg_temp.sent(2, null), pg_temp.sent(3, 'cash'), pg_temp.draft(4),
       pg_temp.draft(5);
select pg_temp.mark_paid(1, 'check', '2026-12-25 02:00:00+00');
-- 6 went out paid with cash, was undone, and was marked paid again with check.
select pg_temp.sent(6, 'cash');
update documents.invoices
   set status = 'sent', paid_at = null, paid_by = null, payment_method = null, sent_paid_with = 'cash',
       paid_undone_by = pg_temp.ann(), paid_undone_at = '2026-12-24 18:00:00+00'
 where id = pg_temp.inv(6);
select pg_temp.mark_paid(6, 'check', '2026-12-26 02:00:00+00');

-- 7 went out paid before issued_on existed. 8 is as 1.
select pg_temp.sent(7, 'cash'), pg_temp.sent(8, null);
set local session_replication_role = replica;
update documents.invoices set issued_on = null where id = pg_temp.inv(7);
set local session_replication_role = origin;
select pg_temp.mark_paid(8, 'check', '2026-12-25 02:00:00+00');

grant usage on schema extensions to jovi_api;
-- As the API for Ann: the outcome, or the SQLSTATE, so each line fails on its own.
create function pg_temp.as_ann(stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.ann(), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  execute stmt into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return sqlstate;
end
$$;
create function pg_temp.resend(n int) returns text language sql as $$
  select pg_temp.as_ann(format('select documents.resend_invoice(%L, %L) ->> ''outcome''',
                               pg_temp.a(), pg_temp.inv(n)))
$$;
create function pg_temp.send(n int, how text) returns text language sql as $$
  select pg_temp.as_ann(format('select documents.send_invoice(%L, %L, %L::text) ->> ''outcome''',
                               pg_temp.a(), pg_temp.inv(n), how))
$$;
-- The payload of the one item of invoice n. emailId is new each time, so only that it is there.
create function pg_temp.item(n int) returns jsonb language sql as $$
  select jsonb_agg(q.payload || jsonb_build_object('emailId', (q.payload ->> 'emailId')::uuid is not null))
    from platform.queue q
   where q.kind = 'documents.email_invoice' and q.payload ->> 'invoiceId' = pg_temp.inv(n)::text
$$;
-- What that payload must be; a null mark means the key is not there at all.
create function pg_temp.expected(n int, mark jsonb) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('invoiceId', pg_temp.inv(n), 'emailId', true, 'paid', mark is not null, 'logoId', null)
    || case when mark is null then '{}' else jsonb_build_object('paidMark', mark) end)
$$;

-- The API version before B452 does not say that it reads paidMark.
create temp table asked_by_old on commit drop as select pg_temp.resend(8) as outcome;
select is(
  jsonb_build_array((select outcome from asked_by_old), pg_temp.item(8)),
  jsonb_build_array('resent', jsonb_set(pg_temp.expected(8, null), '{0,paid}', 'true')),
  'Given the API version from before this shipped, when it resends a paid invoice, then the queue item has no paidMark, so that version can still run it'
);
-- From here on as the API of now, which sets this in each send and resend.
set local documents.paid_mark = 'on';

create temp table asked on commit drop as
  select array[pg_temp.resend(1), pg_temp.resend(2), pg_temp.send(4, 'zelle'), pg_temp.send(5, null)] as outcomes;

select is(
  jsonb_build_array(to_jsonb((select outcomes from asked)),
                    pg_temp.item(1), pg_temp.item(2), pg_temp.item(4), pg_temp.item(5)),
  jsonb_build_array('["resent", "resent", "sent", "sent"]'::jsonb,
                    pg_temp.expected(1, '{"on": "2026-12-24", "with": "check"}'),
                    pg_temp.expected(2, null),
                    pg_temp.expected(4, jsonb_build_object(
                      'on', (now() at time zone 'America/Chicago')::date, 'with', 'zelle')),
                    pg_temp.expected(5, null)),
  'Given a paid invoice, when it is sent or resent, then the queue item has paidMark with the day and the method; an unpaid one has only invoiceId, emailId, paid and logoId'
);

create temp table asked_again on commit drop as select pg_temp.resend(6) as outcome;
select is(
  jsonb_build_array((select outcome from asked_again), pg_temp.item(6)),
  jsonb_build_array('resent', pg_temp.expected(6, '{"on": "2026-12-25", "with": "check"}')),
  'Given an invoice that went out paid with cash, was undone and marked paid again with check, when it is resent, then paidMark has the new day and check'
);

create temp table asked_early on commit drop as select pg_temp.resend(7) as outcome;
select is(
  jsonb_build_array((select outcome from asked_early), pg_temp.item(7)),
  jsonb_build_array('resent', pg_temp.expected(7, '{"on": "2026-12-22", "with": "cash"}')),
  'Given an invoice that went out paid before issued_on existed, when it is resent, then paidMark has its send day in the time zone of the business'
);

-- Dec 23 in Warsaw: the day it went out must stay the one on the saved PDF.
update identity.businesses set time_zone = 'Europe/Warsaw' where id = pg_temp.a();
create temp table asked_abroad on commit drop as select pg_temp.resend(3) as outcome;
select is(
  jsonb_build_array((select outcome from asked_abroad), pg_temp.item(3)),
  jsonb_build_array('resent', pg_temp.expected(3, '{"on": "2026-12-22", "with": "cash"}')),
  'Given an invoice that went out paid with cash, when it is resent after the business changed its time zone, then paidMark has the day it was issued'
);

select * from finish();
rollback;
