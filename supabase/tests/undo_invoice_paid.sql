-- B421 acceptance in the database: who undid a paid mark, its audit rows, the frozen rule and grants.
-- Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
-- The other lines are in apps/api/src/modules/documents/adapters: http/invoices.routes.db.test.ts
-- and storage/invoice-files.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000421' || tag)::uuid
$$;
create function pg_temp.a() returns uuid language sql as $$ select pg_temp.id('00a') $$;
create function pg_temp.ann() returns uuid language sql as $$ select pg_temp.id('a00') $$;
create function pg_temp.job(n int) returns uuid language sql as $$ select pg_temp.id('c' || lpad(n::text, 2, '0')) $$;
create function pg_temp.inv(n int) returns uuid language sql as $$ select pg_temp.id('f' || lpad(n::text, 2, '0')) $$;

-- Fixtures, written as the database owner. Ann owns business A.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.ann(), '+15550042100', now());
insert into identity.users (id, phone, name) values (pg_temp.ann(), '+15550042100', 'Ann');
insert into identity.businesses (id, name, time_zone) values (pg_temp.a(), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.ann(), pg_temp.id('ad0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.a(), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.a(), '+15551421001', 'Carla', 'carla@example.com', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.job(n), pg_temp.a(), pg_temp.id('d01'), pg_temp.id('e00'), '1 Main St', pg_temp.ann()
    from generate_series(1, 5) n;

-- An invoice with one line (2 x 4500, tax 825), sent three hours ago. With `went_out` it was sent
-- as paid that way (paid_at = sent_at); with `later` it was marked paid an hour ago.
create function pg_temp.seed(n int, went_out text, later text) returns void language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  note, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.inv(n), pg_temp.a(), pg_temp.job(n), 1000 + n, 1, 'draft', 825, 'Side door',
          9000, 743, 9743, pg_temp.ann());
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.a(), pg_temp.inv(n), 1, 'Rekey cylinder', 2, 4500, 9000);
  update documents.invoices
     set status = case when went_out is null then 'sent' else 'paid' end,
         sent_at = now() - interval '3 hours', business_name = 'Key Pro',
         customer_name = 'Carla', job_address = '1 Main St', sent_to = 'carla@example.com',
         paid_at = case when went_out is not null then now() - interval '3 hours' end,
         paid_by = case when went_out is not null then pg_temp.ann() end,
         payment_method = went_out
   where id = pg_temp.inv(n);
  if later is not null then
    update documents.invoices
       set status = 'paid', paid_at = now() - interval '1 hour', paid_by = pg_temp.ann(),
           payment_method = later
     where id = pg_temp.inv(n);
  end if;
end
$$;
-- 1 and 2 were marked paid after the send, 3 went out paid with cash, 4 is sent and unpaid.
select pg_temp.seed(1, null, 'check'), pg_temp.seed(2, null, 'check'), pg_temp.seed(3, 'cash', null),
       pg_temp.seed(4, null, null);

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
-- 'ok' when the statement runs, else its SQLSTATE.
create function pg_temp.try(stmt text) returns text language plpgsql as $$
begin
  execute stmt;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;
grant usage on schema extensions to jovi_api;

-- Undo

create function pg_temp.undo_as_ann(n int) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.ann(), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  result := pg_temp.q(format('select documents.undo_invoice_paid(%L, %L) ->> ''outcome''',
                             pg_temp.a(), pg_temp.inv(n)));
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
end
$$;
create temp table audit_before on commit drop as select id from audit.log;
create temp table undone on commit drop as select pg_temp.undo_as_ann(1) as outcome;
select is(
  array[(select outcome from undone),
        pg_temp.q(format($q$select concat_ws(' ', status, paid_undone_by, paid_undone_at = now(),
                                             num_nonnulls(paid_at, paid_by, payment_method))
                              from documents.invoices where id = %L$q$, pg_temp.inv(1)))],
  array['undone', format('sent %s t 0', pg_temp.ann())],
  'Given an undo, when it is saved, then the row has paid_undone_by the owner and paid_undone_at now'
);

select is(
  array[
    (select count(*)::text from audit.log l
      where l.table_name = 'documents.invoices' and l.row_id = pg_temp.inv(1)
        and l.after ->> 'status' = 'paid' and l.after ->> 'payment_method' = 'check'),
    (select string_agg(concat_ws(' ', l.actor_user_id, l.occurred_at = now(), l.before ->> 'status',
                                 (l.before ->> 'paid_at')::timestamptz = now() - interval '1 hour',
                                 l.before ->> 'paid_by', l.before ->> 'payment_method',
                                 l.after ->> 'status'), ';')
       from audit.log l
      where l.id not in (select id from audit_before)
        and l.table_name = 'documents.invoices' and l.row_id = pg_temp.inv(1))],
  array['1', format('%s t paid t %s check sent', pg_temp.ann(), pg_temp.ann())],
  'Given an undo, when it is saved, then audit.log keeps the row of the paid mark, and a new row has the owner, the time, and before it status paid, paid_at, paid_by and payment_method'
);

-- 5: now() is the start of the undo's transaction, so a paid mark it waited for can be later.
select pg_temp.seed(5, null, null);
update documents.invoices
   set status = 'paid', paid_at = now() + interval '1 second', paid_by = pg_temp.ann(), payment_method = 'cash'
 where id = pg_temp.inv(5);
create temp table undone_late on commit drop as select pg_temp.undo_as_ann(5) as outcome;
select is(
  array[(select outcome from undone_late),
        pg_temp.q(format($q$select concat_ws(' ', status, paid_undone_at = now() + interval '1 second')
                              from documents.invoices where id = %L$q$, pg_temp.inv(5)))],
  array['undone', 'sent t'],
  'Given a paid mark saved with a later time than the start of the undo that waited for it, when the undo is saved, then it works and paid_undone_at is the time of the paid mark'
);

-- Trigger. Each write passes the table's own checks but for the part it names; the last two are
-- right, so only the named part refuses the others.

create function pg_temp.set_inv(n int, change text) returns text language sql as $$
  select pg_temp.try(format('update documents.invoices set %s where id = %L', change, pg_temp.inv(n)))
$$;
create function pg_temp.unpay(n int, change text) returns text language sql as $$
  select pg_temp.set_inv(n, 'status = ''sent'', paid_at = null, paid_by = null, payment_method = null' || change)
$$;
create function pg_temp.undone_by_ann(at text) returns text language sql as $$
  select format(', paid_undone_by = %L, paid_undone_at = %s', pg_temp.ann(), at)
$$;
select is(
  array[
    -- Nobody named, only who, only when.
    pg_temp.unpay(2, ''),
    pg_temp.unpay(2, format(', paid_undone_by = %L', pg_temp.ann())),
    pg_temp.unpay(2, ', paid_undone_at = now()'),
    -- Before the paid mark.
    pg_temp.unpay(2, pg_temp.undone_by_ann('paid_at - interval ''1 second''')),
    -- 2 went out unpaid; 3 went out paid with cash.
    pg_temp.unpay(2, pg_temp.undone_by_ann('now()') || ', sent_paid_with = ''check'''),
    pg_temp.unpay(3, pg_temp.undone_by_ann('now()')),
    pg_temp.unpay(3, pg_temp.undone_by_ann('now()') || ', sent_paid_with = ''check'''),
    pg_temp.unpay(2, pg_temp.undone_by_ann('now()')
                     || ', subtotal_cents = 0, tax_cents = 0, total_cents = 0'),
    pg_temp.unpay(2, pg_temp.undone_by_ann('now()') || ', note = ''y'''),
    pg_temp.try(format('update documents.invoice_lines set quantity = 1, total_cents = 4500
                         where invoice_id = %L', pg_temp.inv(2))),
    pg_temp.unpay(2, pg_temp.undone_by_ann('now()')),
    pg_temp.unpay(3, pg_temp.undone_by_ann('now()') || ', sent_paid_with = ''cash''')],
  array_fill('23514'::text, array[10]) || array['ok', 'ok'],
  'Given a paid invoice, when a direct database write makes it sent without saying who undid it and when, with an undo time before the paid mark, with a wrong sent_paid_with, or with a changed line total or note, then the trigger refuses it'
);

-- 2 and 3 are undone now, 4 was never paid. 3 is then marked paid again, which keeps its undo.
create function pg_temp.change_undo(n int) returns text[] language sql as $$
  select array[
    pg_temp.set_inv(n, 'paid_undone_at = now() + interval ''1 minute''' ||
                       case when n = 4 then format(', paid_undone_by = %L', pg_temp.ann()) else '' end),
    pg_temp.set_inv(n, 'paid_undone_by = null, paid_undone_at = null, sent_paid_with = null'),
    pg_temp.set_inv(n, format('sent_paid_with = ''venmo'', paid_undone_by = %L, paid_undone_at = now()',
                              pg_temp.ann()))]
$$;
create temp table changed_sent on commit drop as
  select pg_temp.change_undo(3) as undone, pg_temp.change_undo(4) as never_paid;
create temp table paid_again on commit drop as
  select pg_temp.set_inv(3, format('status = ''paid'', paid_at = now(), paid_by = %L, payment_method = ''check''',
                                   pg_temp.ann())) as outcome;
select is(
  (select undone from changed_sent) || (select never_paid from changed_sent)
    || (select outcome from paid_again) || pg_temp.change_undo(3),
  -- Clearing what is already empty on 4 changes nothing, so it is the one write that runs.
  array['23514', '23514', '23514', '23514', 'ok', '23514', 'ok', '23514', '23514', '23514'],
  'Given a sent or paid invoice, when a direct database write changes paid_undone_at, paid_undone_by or sent_paid_with outside an undo, then the trigger refuses it'
);

-- Permissions

create function pg_temp.undo_as(r text) returns text language plpgsql as $$
begin
  execute format('set local role %I', r);
  execute format('select documents.undo_invoice_paid(%L, %L)', pg_temp.a(), pg_temp.inv(3));
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end
$$;
-- to_regprocedure: null when the function is not there, which is not the same as refused.
select is(
  array[
    pg_temp.undo_as('authenticated'), pg_temp.undo_as('anon'), pg_temp.undo_as('service_role'),
    (to_regprocedure('documents.undo_invoice_paid(uuid,uuid)') is not null)::text,
    (to_regprocedure('documents.went_out_paid_with(documents.invoices)') is not null)::text,
    (select string_agg(r.rolname, ' ' order by r.rolname)
       from pg_roles r
       join pg_proc p on p.oid = to_regprocedure('documents.went_out_paid_with(documents.invoices)')
      where r.oid <> p.proowner and not r.rolsuper
        and has_function_privilege(r.oid, p.oid, 'execute'))],
  array['42501', '42501', '42501', 'true', 'true', null],
  'Given roles authenticated, anon and service_role, when they call documents.undo_invoice_paid, then they are refused; no role but the owner of the function may call documents.went_out_paid_with'
);

select * from finish();
rollback;
