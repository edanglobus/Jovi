-- B591 acceptance in the database: who canceled an invoice or deleted a draft, the audit rows, the frozen
-- rule, one live row per number and version, one draft per job, and grants.
-- Spec: agent-os/specs/2026-12-26-1400-cancel-invoice
-- The other lines are in apps/api/src/modules/documents/adapters: http/invoices.routes.db.test.ts
-- and storage/invoice-files.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000591' || tag)::uuid
$$;
create function pg_temp.a() returns uuid language sql as $$ select pg_temp.id('00a') $$;
create function pg_temp.ann() returns uuid language sql as $$ select pg_temp.id('a00') $$;
create function pg_temp.job(n int) returns uuid language sql as $$ select pg_temp.id('c' || lpad(n::text, 2, '0')) $$;
create function pg_temp.inv(n int) returns uuid language sql as $$ select pg_temp.id('f' || lpad(n::text, 2, '0')) $$;

-- Fixtures, written as the database owner. Ann owns business A. Job n and invoice n share the number n.
-- Jobs 1 to 5 and 9 are Carla's; 6 and 7 Erin's, canceled, as an erase needs no open job.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.ann(), '+15550059100', now());
insert into identity.users (id, phone, name) values (pg_temp.ann(), '+15550059100', 'Ann');
insert into identity.businesses (id, name, time_zone) values (pg_temp.a(), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.a(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.a(), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.a(), pg_temp.ann(), pg_temp.id('ad0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.a(), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.a(), '+15551591001', 'Carla', 'carla@example.com', '1 Main St', 1),
  (pg_temp.id('d02'), pg_temp.a(), '+15551591002', 'Erin', 'erin@example.com', '2 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.job(n), pg_temp.a(), pg_temp.id(case when n in (6, 7) then 'd02' else 'd01' end),
         pg_temp.id('e00'), case when n in (6, 7) then '2 Main St' else '1 Main St' end, pg_temp.ann()
    from generate_series(1, 9) n;
update jobs.jobs set status = 'canceled' where id in (pg_temp.job(6), pg_temp.job(7));

-- A draft with one line (2 x 4500, tax 825); `is_sent`: it went out three hours ago.
create function pg_temp.seed(n int, is_sent boolean) returns void language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  note, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.inv(n), pg_temp.a(), pg_temp.job(n), 1000 + n, 1, 'draft', 825, 'Side door',
          9000, 743, 9743, pg_temp.ann());
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.a(), pg_temp.inv(n), 1, 'Rekey cylinder', 2, 4500, 9000);
  if is_sent then
    update documents.invoices
       set status = 'sent', sent_at = now() - interval '3 hours', business_name = 'Key Pro',
           customer_name = case when n in (6, 7) then 'Erin' else 'Carla' end,
           job_address = '1 Main St', sent_to = 'someone@example.com'
     where id = pg_temp.inv(n);
  end if;
end
$$;
-- 2 and 7 are drafts, the others sent.
select pg_temp.seed(n, n not in (2, 7)) from generate_series(1, 7) n;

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
create function pg_temp.set_inv(n int, change text) returns text language sql as $$
  select pg_temp.try(format('update documents.invoices set %s where id = %L', change, pg_temp.inv(n)))
$$;
create function pg_temp.canceled_by_ann() returns text language sql as $$
  select format('status = ''canceled'', canceled_at = now(), canceled_by = %L', pg_temp.ann())
$$;

-- Ann's call as the API makes it, with the time she saw: 'ok', or the SQLSTATE.
create function pg_temp.cancel_as_ann(n int, seen_at timestamptz) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.ann(), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  begin
    execute 'select documents.cancel_invoice($1, $2, $3)'
      using '00000000-0000-0000-0000-00000059100a'::uuid,
            ('00000000-0000-0000-0000-000000591f' || lpad(n::text, 2, '0'))::uuid, seen_at;
    result := 'ok';
  exception when others then
    result := sqlstate;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
end
$$;

-- Who and when ------------------------------------------------------------------------------------

create temp table audit_before on commit drop as select id from audit.log;
-- What the last writes changed on an invoice: who, when, and the column before and after.
create function pg_temp.audited(n int, col text) returns text language sql as $$
  select string_agg(concat_ws(' ', l.actor_user_id, l.occurred_at = now(),
                              coalesce(l.before ->> col, 'none'), coalesce(l.after ->> col, 'none')), ';')
    from audit.log l
   where l.id not in (select id from audit_before)
     and l.table_name = 'documents.invoices' and l.row_id = pg_temp.inv(n)
$$;

create temp table done on commit drop as
  select pg_temp.cancel_as_ann(1, date_trunc('milliseconds', now())) as canceled,
         pg_temp.cancel_as_ann(2, date_trunc('milliseconds', now())) as deleted;
select is(
  array[(select canceled from done),
        pg_temp.q(format($q$select concat_ws(' ', status, canceled_by, canceled_at = now(),
                                             deleted_at is null)
                              from documents.invoices where id = %L$q$, pg_temp.inv(1))),
        pg_temp.audited(1, 'status')],
  array['ok', format('canceled %s t t', pg_temp.ann()), format('%s t sent canceled', pg_temp.ann())],
  'Given a cancel, when it is saved, then the row has canceled_by and canceled_at, and audit.log has the owner, the time, and status before and after'
);
select is(
  array[(select deleted from done),
        pg_temp.q(format($q$select concat_ws(' ', status, deleted_at = now())
                              from documents.invoices where id = %L$q$, pg_temp.inv(2))),
        (select concat_ws(' ', count(*), bool_and(l.actor_user_id = pg_temp.ann()),
                          bool_and(l.before ->> 'deleted_at' is null),
                          bool_and((l.after ->> 'deleted_at')::timestamptz = now()))
           from audit.log l
          where l.id not in (select id from audit_before)
            and l.table_name = 'documents.invoices' and l.row_id = pg_temp.inv(2))],
  array['ok', 'draft t', '1 t t t'],
  'Given a deleted draft, when it is saved, then its row has deleted_at after, and the owner, in audit.log'
);

-- With no time the person saw, a draft sent meanwhile could be canceled by a press on Delete.
select pg_temp.cancel_as_ann(3, null) as no_time \gset
select is(
  array[(to_regprocedure('documents.cancel_invoice(uuid,uuid,timestamptz)') is not null)::text,
        (select status from documents.invoices where id = pg_temp.inv(3))],
  array['true', 'sent'],
  'Given a sent invoice, when documents.cancel_invoice is called with no seen_at, then it stays sent'
);

-- The frozen rule ---------------------------------------------------------------------------------
-- Each write passes the table's own checks but for the part it names; the last one is right, so only the
-- named part refuses the others.

select is(
  array[
    pg_temp.set_inv(4, 'status = ''canceled'''),
    pg_temp.set_inv(4, 'status = ''canceled'', canceled_at = now()'),
    pg_temp.set_inv(4, format('status = ''canceled'', canceled_by = %L', pg_temp.ann())),
    -- Canceled in name only.
    pg_temp.set_inv(4, format('canceled_at = now(), canceled_by = %L', pg_temp.ann())),
    pg_temp.set_inv(4, pg_temp.canceled_by_ann() || ', subtotal_cents = 0, tax_cents = 0, total_cents = 0'),
    pg_temp.set_inv(4, pg_temp.canceled_by_ann() || ', note = ''y'''),
    pg_temp.set_inv(4, pg_temp.canceled_by_ann() || ', number = 4000'),
    pg_temp.try(format('update documents.invoice_lines set quantity = 1, total_cents = 4500
                         where invoice_id = %L', pg_temp.inv(4))),
    pg_temp.set_inv(4, pg_temp.canceled_by_ann())],
  array_fill('23514'::text, array[8]) || array['ok'],
  'Given a sent invoice, when a direct database write cancels it with no canceled_by, or changes a line, a total or the note with it, then it is refused'
);

-- 4 is canceled now. Erin's 6 too, then she is erased; 7 is her deleted draft.
create temp table frozen on commit drop as
  select array[
    pg_temp.set_inv(4, 'status = ''sent'', canceled_at = null, canceled_by = null'),
    pg_temp.set_inv(4, 'status = ''replaced'', canceled_at = null, canceled_by = null'),
    pg_temp.set_inv(4, format('status = ''paid'', canceled_at = null, canceled_by = null, paid_at = now(),
                               paid_by = %L, payment_method = ''cash''', pg_temp.ann())),
    pg_temp.set_inv(4, 'canceled_at = now() + interval ''1 minute'''),
    pg_temp.set_inv(4, 'note = ''y'''),
    pg_temp.try(format('delete from documents.invoice_lines where invoice_id = %L', pg_temp.inv(4))),
    pg_temp.try(format('delete from documents.invoices where id = %L', pg_temp.inv(4)))] as refused,
    pg_temp.set_inv(6, pg_temp.canceled_by_ann()) as canceled,
    pg_temp.set_inv(7, 'deleted_at = now()') as deleted;
select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.ann(), 'role', 'authenticated')::text, true) as signed_in \gset
select customers.erase(pg_temp.a(), pg_temp.id('d02')) ->> 'outcome' as erased \gset
select set_config('request.jwt.claims', '', true) as signed_out \gset
create function pg_temp.personal(n int) returns text language sql as $$
  select concat_ws(' ', i.status, num_nonnulls(i.customer_name, i.job_address, i.sent_to, i.note), l.text)
    from documents.invoices i join documents.invoice_lines l on l.invoice_id = i.id
   where i.id = pg_temp.inv(n)
$$;
select is(
  (select refused from frozen)
    || array[(select canceled from frozen), (select deleted from frozen), :'erased',
             pg_temp.personal(6), pg_temp.personal(7), pg_temp.personal(4)],
  array_fill('23514'::text, array[7])
    || array['ok', 'ok', 'erased', 'canceled 0 erased', 'draft 0 erased', 'canceled 4 Rekey cylinder'],
  'Given a canceled invoice, when a direct database write gives it another status or deletes the row, then it is refused; an erase of its customer still clears its details'
);

-- 5 is sent and 4 canceled. The draft 7 was deleted above, so the write itself is right.
select is(
  array[pg_temp.set_inv(5, 'deleted_at = now()'), pg_temp.set_inv(4, 'deleted_at = now()')],
  array['23514', '23514'],
  'Given a sent or a canceled invoice, when a direct database write sets deleted_at, then it is refused'
);

-- One live row per number and version -------------------------------------------------------------

-- Job 9 has no invoice, so no other rule can refuse the second one.
create function pg_temp.draft_numbered(n int, job int, number int) returns text language sql as $$
  select pg_temp.try(format(
    'insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                     subtotal_cents, tax_cents, total_cents, created_by)
     values (%L, %L, %L, %s, 1, ''draft'', 0, 0, 0, 0, %L)',
    pg_temp.inv(n), pg_temp.a(), pg_temp.job(job), number, pg_temp.ann()))
$$;
create temp table twice on commit drop as
  select pg_temp.draft_numbered(20, 8, 1020) as first, pg_temp.draft_numbered(21, 9, 1020) as second;
create temp table after_delete on commit drop as
  select pg_temp.set_inv(20, 'deleted_at = now()') as deleted,
         pg_temp.draft_numbered(21, 9, 1020) as again;
select is(
  (select array[first, second] from twice) || (select array[deleted, again] from after_delete),
  array['ok', '23505', 'ok', 'ok'],
  'Given two rows of one number and version not deleted, when the second is written, then it is refused'
);

-- The numbers differ, so only the job can refuse the second one. Job 5 has a sent invoice.
create temp table drafts on commit drop as
  select pg_temp.draft_numbered(22, 8, 1021) as first, pg_temp.draft_numbered(23, 8, 1022) as second,
         pg_temp.draft_numbered(24, 5, 1023) as beside_sent;
create temp table drafts_after on commit drop as
  select pg_temp.set_inv(22, 'deleted_at = now()') as deleted, pg_temp.draft_numbered(23, 8, 1022) as again;
select is(
  (select array[first, second, beside_sent] from drafts) || (select array[deleted, again] from drafts_after),
  array['ok', '23505', 'ok', 'ok', 'ok'],
  'Given a job with a draft not deleted, when a second draft is written, then it is refused'
);

-- Permissions -------------------------------------------------------------------------------------

create function pg_temp.call_as(r text, stmt text) returns text language plpgsql as $$
begin
  execute format('set local role %I', r);
  execute stmt;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end
$$;
select is(
  array(select pg_temp.call_as(r, format(stmt, pg_temp.a(), pg_temp.inv(5)))
          from unnest(array['authenticated', 'anon', 'service_role']) with ordinality a(r, x),
               unnest(array['select documents.cancel_invoice(%L, %L, now())',
                            'select documents.canceled_invoice(%L, %L)']) with ordinality b(stmt, y)
         order by x, y)
    || (select status from documents.invoices where id = pg_temp.inv(5)),
  array_fill('42501'::text, array[6]) || array['sent'],
  'Given roles authenticated, anon and service_role, when they call documents.cancel_invoice or documents.canceled_invoice, then they are refused'
);
select is(
  (select array_agg(concat_ws(' ', p.proname,
                              has_function_privilege('jovi_api', p.oid, 'execute'),
                              has_function_privilege('authenticated', p.oid, 'execute'),
                              has_function_privilege('anon', p.oid, 'execute'),
                              has_function_privilege('service_role', p.oid, 'execute'))
                    order by p.proname)
     from pg_proc p
    where p.pronamespace = 'documents'::regnamespace
      and p.proname in ('cancel_invoice', 'canceled_invoice')),
  array['cancel_invoice t f f f', 'canceled_invoice t f f f'],
  'Given the two new functions, when their grants are checked, then only jovi_api may call them'
);

select * from finish();
rollback;
