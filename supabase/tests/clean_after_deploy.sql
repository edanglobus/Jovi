-- B447, B529 and B538 acceptance in the database: what was kept only for an older API version is gone,
-- and a paid invoice, a decision and a send work the same without its two settings.
-- Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
-- The API lines are in invoice-email.test.ts, invoice-files.db.test.ts and estimate.page.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Fixtures, written as the database owner. Olive owns Key Pro (a) and Bare Keys (b), which has no
-- postal address. Ann is a tech of Key Pro.
create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-000000447' || tag)::uuid $$;
create function pg_temp.a() returns uuid language sql immutable as $$ select pg_temp.id('00a') $$;
create function pg_temp.b() returns uuid language sql immutable as $$ select pg_temp.id('00b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0a1') $$;
-- Job n has invoice n or estimate n.
create function pg_temp.job(n int) returns uuid language sql immutable as $$
  select pg_temp.id('1' || lpad(n::text, 2, '0')) $$;
create function pg_temp.doc(n int) returns uuid language sql immutable as $$
  select pg_temp.id('2' || lpad(n::text, 2, '0')) $$;

insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15550447010', now()), (pg_temp.ann(), '+15550447011', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15550447010', 'Olive'), (pg_temp.ann(), '+15550447011', 'Ann');
insert into identity.businesses (id, name, time_zone, phone, address_street, address_city, address_region,
                                 address_postal_code, address_country) values
  (pg_temp.a(), 'Key Pro', 'America/Chicago', '+15125550100', '100 Congress Ave', 'Austin', 'TX', '78701', 'US'),
  (pg_temp.b(), 'Bare Keys', 'America/Chicago', '+15125550200', null, null, null, null, null);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner'), (pg_temp.id('ad1'), pg_temp.a(), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.b(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions
  union all select pg_temp.b(), pg_temp.id('bd0'), key from identity.permissions
  union all select pg_temp.a(), pg_temp.id('ad1'), k from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.olive(), pg_temp.id('ad0')), (pg_temp.a(), pg_temp.ann(), pg_temp.id('ad1')),
  (pg_temp.b(), pg_temp.olive(), pg_temp.id('bd0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0e1'), pg_temp.a(), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('0e2'), pg_temp.b(), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('0c1'), pg_temp.a(), '+15554470001', 'Carla', 'carla@example.com', '1 Main St', 1),
  (pg_temp.id('0c2'), pg_temp.b(), '+15554470002', 'Dee', 'dee@example.com', '2 Main St', 1);
-- 1 and 2 have an invoice, 3 and 4 an estimate and Ann as their tech, 5 is of Bare Keys.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, tech_id)
  select pg_temp.job(n), pg_temp.a(), pg_temp.id('0c1'), pg_temp.id('0e1'), '1 Main St', pg_temp.olive(),
         case when n in (3, 4) then pg_temp.ann() end
    from generate_series(1, 4) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.job(5), pg_temp.b(), pg_temp.id('0c2'), pg_temp.id('0e2'), '2 Main St', pg_temp.olive());

-- Sent unpaid on Dec 22 in Chicago, and marked paid there on Dec 24 (Dec 25 in UTC).
create function pg_temp.paid_invoice(n int) returns void language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.doc(n), pg_temp.a(), pg_temp.job(n), 1000 + n, 1, 'draft', 825, 9000, 743, 9743,
          pg_temp.olive());
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.a(), pg_temp.doc(n), 1, 'Rekey cylinder', 2, 4500, 9000);
  update documents.invoices
     set status = 'sent', sent_at = '2026-12-23 02:00:00+00', issued_on = '2026-12-22',
         business_name = 'Key Pro', customer_name = 'Carla', job_address = '1 Main St',
         business_address = '{"street":"100 Congress Ave","city":"Austin","region":"TX","postal_code":"78701","country":"US"}',
         sent_to = 'carla@example.com'
   where id = pg_temp.doc(n);
  update documents.invoices
     set status = 'paid', paid_at = '2026-12-25 02:00:00+00', paid_by = pg_temp.olive(), payment_method = 'check'
   where id = pg_temp.doc(n);
end
$$;
-- A draft estimate of $97.43, or a sent one.
create function pg_temp.estimate(n int, business uuid, is_sent boolean) returns void language plpgsql as $$
begin
  insert into jobs.estimates (id, business_id, job_id, number, version, status, tax_basis_points,
                              valid_days, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.doc(n), business, pg_temp.job(n), 1000 + n, 1, 'draft', 825, 30, 9000, 743, 9743,
          pg_temp.olive());
  insert into jobs.estimate_lines (business_id, estimate_id, position, text, quantity, unit_cents, total_cents)
  values (business, pg_temp.doc(n), 1, 'Rekey cylinder', 2, 4500, 9000);
  if is_sent then
    update jobs.estimates set status = 'sent', sent_at = now(), valid_until = now() + interval '30 days'
     where id = pg_temp.doc(n);
  end if;
end
$$;
select pg_temp.paid_invoice(1), pg_temp.paid_invoice(2), pg_temp.estimate(3, pg_temp.a(), true),
       pg_temp.estimate(4, pg_temp.a(), true), pg_temp.estimate(5, pg_temp.b(), false);

grant usage on schema extensions to jovi_api;
-- As the API for Olive: the outcome, or the SQLSTATE, so each line fails on its own.
create function pg_temp.as_olive(call text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.olive(), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  execute format('select %s ->> ''outcome''', call) into result;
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
  select pg_temp.as_olive(format('documents.resend_invoice(%L, %L)', pg_temp.a(), pg_temp.doc(n))) $$;
create function pg_temp.approve(n int) returns text language sql as $$
  select pg_temp.as_olive(format('jobs.decide_estimate_by_hand(%L, %L, ''approved'', ''phone'', 9743)',
                                 pg_temp.a(), pg_temp.doc(n))) $$;
-- The queue items of invoice n, without the ids that differ per invoice and per email.
create function pg_temp.items(n int) returns jsonb language sql as $$
  select jsonb_agg(q.payload - 'invoiceId' - 'emailId') from platform.queue q
   where q.kind = 'documents.email_invoice' and q.payload ->> 'invoiceId' = pg_temp.doc(n)::text $$;
-- Who got which notice about job n, and whether it is pushed.
create function pg_temp.told(n int) returns text[] language sql as $$
  select coalesce(array_agg(concat_ws(' ', u.name, x.category, (
             select count(*) from platform.outbox o
              where o.name = 'NotificationSaved' and o.payload ->> 'notificationId' = x.id::text), 'push')
           order by u.name), '{}')
    from messaging.notifications x join identity.users u on u.id = x.user_id
   where x.job_id = pg_temp.job(n) and x.category like 'estimate\_%' $$;
create function pg_temp.status(n int) returns text language sql as $$
  select status from jobs.estimates where id = pg_temp.doc(n) $$;

-- Dropped functions --------------------------------------------------------------------------------

select is(
  (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname, p.proname) in (('jobs', 'stored_job_number'), ('identity', 'email_send_counts'),
                                     ('identity', 'email_add_code'))),
  array['identity.email_add_code(text,text,text,text,timestamp with time zone,timestamp with time zone,uuid)',
        'identity.email_send_counts(text,text,text,timestamp with time zone,timestamp with time zone)'],
  'Given the migrated database, when its functions are read, then `jobs.stored_job_number` is gone, and `identity.email_send_counts` and `identity.email_add_code` each exist once, with the purpose and with the person'
);

-- Dropped settings ---------------------------------------------------------------------------------

-- This session's own functions are left out.
select is(
  (select coalesce(array_agg(p.oid::regproc::text order by p.oid::regproc::text), '{}')
     from pg_proc p
    where p.pronamespace <> pg_my_temp_schema()
      and p.prosrc ~ 'documents\.paid_mark|jobs\.emails_estimates'),
  '{}'::text[],
  'Given the migrated database, when the source of every function is read, then none names `documents.paid_mark` or `jobs.emails_estimates`'
);

-- Neither setting is set up to here; the version now on dev, which sets both, comes last.
create temp table answers (name text primary key, answer text) on commit drop;
insert into answers values ('resend', pg_temp.resend(1));
insert into answers values ('approve', pg_temp.approve(3));
insert into answers values ('send', pg_temp.as_olive(format('jobs.send_estimate(%L, %L)', pg_temp.b(), pg_temp.doc(5))));

select is(
  jsonb_build_array((select answer from answers where name = 'resend'), pg_temp.items(1)),
  '["resent", [{"paid": true, "logoId": null, "paidMark": {"on": "2026-12-24", "with": "check"}}]]'::jsonb,
  'Given a transaction that sets neither setting, when a paid invoice is resent, then the queue item has paidMark with the day and the method'
);

select is(
  array[(select answer from answers where name = 'approve'), pg_temp.status(3), pg_temp.told(3)::text],
  array['decided', 'approved', '{"Ann estimate_approved 1 push"}'],
  'Given a transaction that sets neither setting, when an estimate is decided by hand, then the decision is saved and the job''s tech gets the notice and its push'
);

select is(
  array[(select answer from answers where name = 'send'), pg_temp.status(5)],
  array['no_business_address', 'draft'],
  'Given a transaction that sets neither setting and a business with no postal address, when an estimate is sent, then it answers no_business_address and the estimate stays a draft'
);

set local documents.paid_mark = 'on';
set local jobs.emails_estimates = 'on';
insert into answers values ('resend on dev', pg_temp.resend(2));
insert into answers values ('approve on dev', pg_temp.approve(4));
select is(
  jsonb_build_array((select answer from answers where name = 'resend on dev'), pg_temp.items(2),
                    (select answer from answers where name = 'approve on dev'), pg_temp.told(4)),
  jsonb_build_array((select answer from answers where name = 'resend'), pg_temp.items(1),
                    (select answer from answers where name = 'approve'), pg_temp.told(3)),
  'Given the API version now on dev, which still sets both settings, when it resends a paid invoice and decides an estimate, then the queue item and the notices are the same as without them'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  (select array_agg(concat_ws(' ', p.proname, coalesce((
             select string_agg(r, ' ' order by r)
               from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
              where has_function_privilege(r, p.oid, 'execute')), 'nobody')) order by p.proname, p.pronargs)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname, p.proname) in (('documents', 'queue_invoice_email'), ('jobs', 'save_estimate_decision'),
                                     ('jobs', 'send_estimate'), ('identity', 'email_send_counts'),
                                     ('identity', 'email_add_code'))),
  array['email_add_code jovi_api', 'email_send_counts jovi_api', 'queue_invoice_email nobody',
        'save_estimate_decision nobody', 'send_estimate jovi_api'],
  'Given anon, authenticated and service_role, when the grants of the three replaced functions and the two kept email code functions are read, then they may run none; `jovi_api` may run `jobs.send_estimate`, `identity.email_send_counts` and `identity.email_add_code`, not the two inner ones'
);

select * from finish();
rollback;
