-- B335 acceptance: invoices in the database. Spec: agent-os/specs/2026-12-22-1802-invoice-api
-- The route lines are in apps/api/src/modules/documents/adapters/http/invoices.routes.db.test.ts.
-- B570 (an edit and a send check what the person saw) is last.
-- Spec: agent-os/specs/2026-12-24-0600-invoice-seen-version
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Fixtures, written as the database owner. Ann owns business A.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000335a1', '+15550033501', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000335a1', '+15550033501', 'Ann');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000033500a', 'Key Pro', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000335ad', '00000000-0000-0000-0000-00000033500a', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000033500a', '00000000-0000-0000-0000-0000000335ad', key
    from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000033500a', '00000000-0000-0000-0000-0000000335a1', '00000000-0000-0000-0000-0000000335ad');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000335e1', '00000000-0000-0000-0000-00000033500a', 'rekey', 'Rekey', 'key', 60);
-- Carla (f1) stays, Erin (f2) is erased.
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000335f1', '00000000-0000-0000-0000-00000033500a', '+15551112222', 'Carla', 'carla@example.com', '1 Main St', 1),
  ('00000000-0000-0000-0000-0000000335f2', '00000000-0000-0000-0000-00000033500a', '+15551113333', 'Erin', 'erin@example.com', '2 Main St', 1);

create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000033500a'::uuid $$;
create function pg_temp.erin() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000335f2'::uuid $$;
-- Job n and invoice n (version 1) share the number n.
create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000003351' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.inv(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000003352' || lpad(n::text, 2, '0'))::uuid $$;

-- Jobs 1-9 and 12 are Carla's, 10 and 11 Erin's (canceled: an erase needs no open job).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.job(n), pg_temp.a(),
         case when n in (10, 11) then pg_temp.erin() else '00000000-0000-0000-0000-0000000335f1' end,
         '00000000-0000-0000-0000-0000000335e1', case when n in (10, 11) then '2 Main St' else '1 Main St' end,
         '00000000-0000-0000-0000-0000000335a1'
    from generate_series(1, 12) n;
update jobs.jobs set status = 'canceled' where id in (pg_temp.job(10), pg_temp.job(11));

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

-- A draft with one line (2 x 4500, tax 825), written as the owner of the database.
create function pg_temp.seed(n int) returns void language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                  note, subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.inv(n), pg_temp.a(), pg_temp.job(n), 1000 + n, 1, 'draft', 825, 'Side door',
          9000, 743, 9743, '00000000-0000-0000-0000-0000000335a1');
  insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.a(), pg_temp.inv(n), 1, 'Rekey cylinder', 2, 4500, 9000);
end
$$;

create function pg_temp.mark_sent(n int, customer text, address text, email text) returns void
language plpgsql as $$
begin
  update documents.invoices
     set status = 'sent', sent_at = now(), business_name = 'Key Pro', business_phone = '+15550033500',
         business_address = '{"street": "9 Oak St", "unit": null, "city": "Austin", "region": "TX", "postal_code": "78701", "country": "US"}',
         customer_name = customer, job_address = address, sent_to = email
   where id = pg_temp.inv(n);
end
$$;

-- Carla's: 1 is sent, 2 a draft, 9 paid, 12 replaced. Erin's: 10 sent, 11 a draft.
do $$
begin
  if to_regclass('documents.invoices') is null then return; end if;
  perform pg_temp.seed(n) from unnest(array[1, 2, 9, 10, 11, 12]) n;
  perform pg_temp.mark_sent(1, 'Carla', '1 Main St', 'carla@example.com');
  perform pg_temp.mark_sent(10, 'Erin', '2 Main St', 'erin@example.com');
  perform pg_temp.mark_sent(n, 'Carla', '1 Main St', 'carla@example.com') from unnest(array[9, 12]) n;
  update documents.invoices
     set status = 'paid', paid_at = now(), paid_by = created_by, payment_method = 'cash'
   where id = pg_temp.inv(9);
  update documents.invoices set status = 'replaced' where id = pg_temp.inv(12);
end
$$;

-- Money

-- A new draft on its own job each time, so no other rule can refuse it.
create function pg_temp.raw(n int, status text, subtotal int, tax int, total int) returns text
language sql as $$
  select pg_temp.try(format(
    'insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
       subtotal_cents, tax_cents, total_cents, created_by)
     values (pg_temp.a(), pg_temp.job(%s), %s, 1, %L, 0, %s, %s, %s,
       ''00000000-0000-0000-0000-0000000335a1'')', n, 2000 + n, status, subtotal, tax, total))
$$;
create function pg_temp.raw_line(pos int, unit int, total int) returns text language sql as $$
  select pg_temp.try(format(
    'insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
     values (pg_temp.a(), pg_temp.inv(2), %s, ''x'', 2, %s, %s)', pos, unit, total))
$$;
select is(
  array[pg_temp.raw(3, 'draft', 100, 0, 100), pg_temp.raw(4, 'draft', 100, 0, 99),
        pg_temp.raw(5, 'draft', 100, 1, 101), pg_temp.raw(6, 'draft', -100, 0, -100),
        pg_temp.raw(7, 'approved', 100, 0, 100),
        pg_temp.raw_line(2, 100, 200), pg_temp.raw_line(3, 100, 199), pg_temp.raw_line(4, -1, -2)],
  array['ok', '23514', '23514', '23514', '23514', 'ok', '23514', '23514'],
  'Given a direct table write that skips the API with a wrong total, negative cents or a bad status, when it runs, then the database refuses it'
);

-- Send (frozen). Every write below would be fine on a draft, so only the frozen rule refuses it.

create function pg_temp.set_sent(change text) returns text language sql as $$
  select pg_temp.try(format('update documents.invoices set %s where id = %L', change, pg_temp.inv(1)))
$$;
select is(
  array(select pg_temp.try(stmt) from unnest(array[
    format('update documents.invoice_lines set text = ''y'' where invoice_id = %L', pg_temp.inv(1)),
    format('delete from documents.invoice_lines where invoice_id = %L', pg_temp.inv(1)),
    format('insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
            values (pg_temp.a(), %L, 2, ''z'', 1, 1, 1)', pg_temp.inv(1)),
    format('delete from documents.invoices where id = %L', pg_temp.inv(1))
  ]) with ordinality t(stmt, n) order by n)
  || array(select pg_temp.set_sent(change) from unnest(array[
    'tax_basis_points = 0, tax_cents = 0, total_cents = subtotal_cents',
    'subtotal_cents = 0, tax_cents = 0, total_cents = 0',
    'note = ''y''', 'business_name = ''y''', 'business_phone = ''+15550033599''',
    'business_address = ''{"street": "y"}''', 'customer_name = ''y''', 'job_address = ''y''',
    'sent_to = ''y@example.com'''
  ]) with ordinality t(change, n) order by n),
  array_fill('23514'::text, array[13]),
  'Given a sent invoice, when a direct database write changes its lines, tax, note, totals or saved details, or deletes it, then the trigger refuses it'
);

-- Each new row passes the table's own checks, so only the frozen rule refuses it.
create function pg_temp.set_inv(n int, change text) returns text language sql as $$
  select pg_temp.try(format('update documents.invoices set %s where id = %L', change, pg_temp.inv(n)))
$$;
select is(
  array[
    pg_temp.set_inv(9, 'status = ''sent'', paid_at = null, paid_by = null, payment_method = null'),
    pg_temp.set_inv(12, 'status = ''sent'''),
    pg_temp.set_inv(9, 'payment_method = ''check'''),
    pg_temp.set_inv(9, 'paid_at = paid_at - interval ''1 day'''),
    pg_temp.try(format('delete from documents.invoices where id = %L', pg_temp.inv(9))),
    pg_temp.set_inv(2, 'status = ''replaced'', sent_at = now(), business_name = ''Key Pro''')],
  array_fill('23514'::text, array[6]),
  'Given a paid or replaced invoice, when a direct database write makes it sent, changes how or when it was paid, or deletes it, or turns a draft into replaced, then the trigger refuses it'
);
select is(
  pg_temp.try(format(
    'insert into documents.invoices (business_id, job_id, number, version, previous_version_id, status,
       tax_basis_points, subtotal_cents, tax_cents, total_cents, business_name, created_by, sent_at,
       paid_at, paid_by, payment_method)
     select business_id, job_id, number, 2, id, ''paid'', 0, 0, 0, 0, ''Key Pro'', created_by, now(),
            now(), created_by, ''cash''
       from documents.invoices where id = %L', pg_temp.inv(9))),
  '23505',
  'Given a job with a paid version, when a direct database write saves a second paid version of it, then the database refuses it'
);

-- Erase

select is(
  array[pg_temp.try(format('update documents.invoice_lines set text = ''erased'' where invoice_id = %L', pg_temp.inv(1))),
        pg_temp.set_sent('customer_name = null')],
  array['23514', '23514'],
  'Given no erase is running, when a write sets a sent line''s text to erased or clears the customer''s name, then the trigger refuses it'
);

-- What an erase clears, then what it keeps.
create function pg_temp.personal(n int) returns text language sql as $$
  select pg_temp.q(format(
    'select concat_ws('' | '', coalesce(i.customer_name, ''null''), coalesce(i.job_address, ''null''),
                      coalesce(i.sent_to, ''null''), coalesce(i.note, ''null''), l.text)
       from documents.invoices i join documents.invoice_lines l on l.invoice_id = i.id and l.position = 1
      where i.id = %L', pg_temp.inv(n)))
$$;
create function pg_temp.kept(n int) returns text language sql as $$
  select pg_temp.q(format(
    'select concat_ws('' | '', i.number, i.status, i.total_cents, i.business_name, i.created_at, i.sent_at,
                      l.quantity, l.unit_cents, l.total_cents)
       from documents.invoices i join documents.invoice_lines l on l.invoice_id = i.id and l.position = 1
      where i.id = %L', pg_temp.inv(n)))
$$;
create temp table before_erase as
  select pg_temp.kept(10) as sent, pg_temp.kept(11) as draft, pg_temp.personal(1) as carla;

grant usage on schema extensions to jovi_api;
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-0000-0000-0000000335a1", "role": "authenticated"}', true);
set local role jovi_api;
select customers.erase('00000000-0000-0000-0000-00000033500a', '00000000-0000-0000-0000-0000000335f2') ->> 'outcome' as outcome \gset erase_
reset role;
select set_config('request.jwt.claims', '', true);

select is(
  array[:'erase_outcome', pg_temp.personal(10), pg_temp.personal(11), pg_temp.kept(10), pg_temp.kept(11),
        pg_temp.personal(1)],
  (select array['erased', 'null | null | null | null | erased', 'null | null | null | null | erased',
                b.sent, b.draft, 'Carla | 1 Main St | carla@example.com | Side door | Rekey cylinder']
     from before_erase b),
  'Given a customer is erased, when their jobs'' invoices are read, then billTo, sentTo and note are null, the line text is erased, and number, amounts and dates stay, for drafts and sent copies (another customer''s stay whole)'
);

-- A copy restored from before the erase: Erin's values are back, triggers off like a restore.
set local session_replication_role = replica;
update customers.customers
   set phone = '+15551113333', name = 'Erin', email = 'erin@example.com', last_address = '2 Main St',
       deleted_at = null
 where id = pg_temp.erin();
do $$
begin
  if to_regclass('documents.invoices') is null then return; end if;
  update documents.invoices
     set customer_name = 'Erin', job_address = '2 Main St', sent_to = 'erin@example.com', note = 'Side door'
   where id = pg_temp.inv(10);
  update documents.invoices set note = 'Side door' where id = pg_temp.inv(11);
  update documents.invoice_lines set text = 'Rekey cylinder'
   where invoice_id in (pg_temp.inv(10), pg_temp.inv(11));
end
$$;
set local session_replication_role = origin;
create temp table restored as select pg_temp.personal(10) as sent;
select platform.re_erase() as erased_again \gset
select is(
  array[(select sent from restored), pg_temp.personal(10), pg_temp.personal(11), pg_temp.personal(1)],
  array['Erin | 2 Main St | erin@example.com | Side door | Rekey cylinder',
        'null | null | null | null | erased', 'null | null | null | null | erased',
        'Carla | 1 Main St | carla@example.com | Side door | Rekey cylinder'],
  'Given a restored copy with a listed erased customer, when platform.re_erase runs, then their invoices are erased again'
);

-- Permissions

create function pg_temp.tries_as(r text) returns text[] language plpgsql as $$
declare
  result text[] := '{}';
  stmt text;
  ids text := format('%L, %L', pg_temp.a(), pg_temp.inv(2));
  job_ids text := format('%L, %L', pg_temp.a(), pg_temp.job(8));
begin
  foreach stmt in array array[
    'select count(*) from documents.invoices', 'select count(*) from documents.invoice_lines',
    'update documents.invoices set note = ''x''', 'delete from documents.invoices',
    'insert into documents.invoices (business_id) values (null)',
    'update documents.invoice_lines set text = ''x''', 'delete from documents.invoice_lines',
    'insert into documents.invoice_lines (business_id) values (null)',
    format('select documents.create_invoice(%s, ''{}''::jsonb)', job_ids),
    format('select documents.job_invoice(%s)', job_ids),
    format('select documents.invoice(%s)', ids),
    format('select documents.edit_invoice(%s, ''{}''::jsonb)', ids),
    format('select documents.send_invoice(%s, null::text)', ids),
    format('select documents.revise_invoice(%s)', ids),
    format('select documents.pay_invoice(%s, ''cash''::text)', ids),
    format('select documents.resend_invoice(%s)', ids),
    format('select documents.invoice_pdf(%s)', ids),
    format('select documents.invoice_to_email(%s)', ids)]
  loop
    begin
      execute format('set local role %I', r);
      execute stmt;
      reset role;
      result := result || 'ok'::text;
    exception when others then
      reset role;
      result := result || sqlstate;
    end;
  end loop;
  return result;
end
$$;
select is(
  pg_temp.tries_as('authenticated') || pg_temp.tries_as('anon') || pg_temp.tries_as('service_role'),
  array_fill('42501'::text, array[54]),
  'Given roles authenticated, anon and service_role, when they read or write the documents tables or call their functions, then they are refused'
);
-- jobs.invoice_job is the door the invoice functions use: no role calls it itself.
select is(
  array[
    (select string_agg(p.proname, ' ' order by p.proname) from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'documents' and has_function_privilege('jovi_api', p.oid, 'execute')),
    (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'documents' and c.relkind = 'r'
        and has_table_privilege('jovi_api', c.oid, 'select, insert, update, delete')),
    (select string_agg(has_function_privilege('jovi_api', p.oid, 'execute')::text, ' ') from pg_proc p
      where p.pronamespace = 'jobs'::regnamespace and p.proname = 'invoice_job')],
  array['cancel_invoice canceled_invoice create_invoice edit_invoice hold_invoice_email invoice invoice_inbox invoice_pdf invoice_to_email job_invoice pay_invoice resend_invoice revise_invoice send_invoice settle_invoice_email undo_invoice_paid undone_invoice', '0', 'false'],
  'Given the documents schema, when the grants of jovi_api are checked, then jovi_api may only call the invoice functions'
);

-- Audit

select is(
  array(select distinct format('%s %s', e.key, e.value)
          from audit.log l
         cross join lateral (select * from jsonb_each_text(coalesce(l.before, '{}'))
                             union all select * from jsonb_each_text(coalesce(l.after, '{}'))) e
         where l.business_id = pg_temp.a() and e.value is not null
           and ((l.table_name = 'documents.invoices'
                 and e.key in ('note', 'customer_name', 'job_address', 'sent_to',
                               'business_name', 'business_phone', 'business_address'))
                or (l.table_name = 'documents.invoice_lines' and e.key = 'text'))
         order by 1),
  array['business_address changed', 'business_name changed', 'business_phone changed',
        'customer_name changed', 'job_address changed', 'note changed', 'sent_to changed', 'text changed'],
  'Given an invoice change, when it is saved, then audit.log has the row with the note, line text, customer name, job address, sent to and the business''s name, phone and address logged as "changed"'
);

-- Edited and sent as the person saw it (B570) -----------------------------------------------------

-- A send needs the business's address. Jobs 40-44 are Carla's, each with a draft.
update identity.businesses
   set address_street = '9 Oak St', address_city = 'Austin', address_region = 'TX',
       address_postal_code = '78701', address_country = 'US'
 where id = pg_temp.a();
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select pg_temp.job(n), pg_temp.a(), '00000000-0000-0000-0000-0000000335f1',
         '00000000-0000-0000-0000-0000000335e1', '1 Main St', '00000000-0000-0000-0000-0000000335a1'
    from generate_series(40, 44) n;
select pg_temp.seed(n) from generate_series(40, 44) n;

-- The trigger sets updated_at on every write, so it is off while the time is set.
set local session_replication_role = replica;
update documents.invoices set updated_at = '2026-12-22T10:00:00.123456Z'
 where id in (pg_temp.inv(40), pg_temp.inv(41), pg_temp.inv(42));
set local session_replication_role = origin;

-- Ann's call as the API makes it: the outcome, or the SQLSTATE.
create function pg_temp.as_ann(stmt text) returns text language plpgsql as $$
declare
  result text;
begin
  perform set_config('request.jwt.claims',
    '{"sub": "00000000-0000-0000-0000-0000000335a1", "role": "authenticated"}', true);
  set local role jovi_api;
  execute stmt into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result::jsonb ->> 'outcome';
exception when others then
  reset role;
  return sqlstate;
end
$$;
create function pg_temp.edit_seen(n int, seen_at text) returns text language sql as $$
  select pg_temp.as_ann(format(
    'select documents.edit_invoice(%L, %L, ''{"note": "Edited"}'', %L::timestamptz)::text',
    pg_temp.a(), pg_temp.inv(n), seen_at))
$$;
create function pg_temp.send_seen(n int, seen_at text) returns text language sql as $$
  select pg_temp.as_ann(format(
    'select documents.send_invoice(%L, %L, null::text, %L::timestamptz)::text',
    pg_temp.a(), pg_temp.inv(n), seen_at))
$$;
create function pg_temp.status_and_note(n int) returns text language sql as $$
  select pg_temp.q(format(
    'select concat_ws('' '', status, note) from documents.invoices where id = %L', pg_temp.inv(n)))
$$;

select pg_temp.edit_seen(40, '2026-12-22T10:00:00.123Z') as edit_40 \gset
select pg_temp.send_seen(41, '2026-12-22T10:00:00.123Z') as send_41 \gset
select pg_temp.edit_seen(42, '2026-12-22T10:00:00.122Z') as edit_older \gset
select pg_temp.edit_seen(42, '2026-12-22T10:00:00.124Z') as edit_later \gset
select pg_temp.send_seen(42, '2026-12-22T10:00:00.122Z') as send_older \gset
select pg_temp.send_seen(42, '2026-12-22T10:00:00.124Z') as send_later \gset
select is(
  array[:'edit_40', pg_temp.status_and_note(40), :'send_41', pg_temp.status_and_note(41),
        :'edit_older', :'edit_later', :'send_older', :'send_later', pg_temp.status_and_note(42)],
  array['edited', 'draft Edited', 'sent', 'sent Side door',
        'invoice_changed', 'invoice_changed', 'invoice_changed', 'invoice_changed', 'draft Side door'],
  'Given an invoice saved at 10:00:00.123456, when it is edited or sent with updatedAt 10:00:00.123Z, then it is saved; with 10:00:00.122Z or 10:00:00.124Z the database answers invoice_changed'
);

select is(
  (select array_agg(concat_ws(' ', p.proname, p.proargtypes::regtype[]::text,
                              has_function_privilege('jovi_api', p.oid, 'execute'),
                              has_function_privilege('authenticated', p.oid, 'execute'),
                              has_function_privilege('anon', p.oid, 'execute'),
                              has_function_privilege('service_role', p.oid, 'execute'))
                    order by p.proname, p.pronargs)
     from pg_proc p
    where p.pronamespace = 'documents'::regnamespace
      and p.proname in ('edit_invoice', 'send_invoice')),
  array['edit_invoice [0:3]={uuid,uuid,jsonb,"timestamp with time zone"} t f f f',
        'send_invoice [0:3]={uuid,uuid,text,"timestamp with time zone"} t f f f'],
  'Given roles authenticated, anon and service_role, when they call the new documents.edit_invoice or documents.send_invoice, then they are refused; only jovi_api may call them, and only one version of each exists'
);

select pg_temp.as_ann(format('select documents.edit_invoice(%L, %L, ''{"note": "Edited"}'')::text',
                             pg_temp.a(), pg_temp.inv(43))) as edit_43 \gset
select pg_temp.as_ann(format('select documents.send_invoice(%L, %L, null::text)::text',
                             pg_temp.a(), pg_temp.inv(44))) as send_44 \gset
select is(
  array[:'edit_43', pg_temp.status_and_note(43), :'send_44', pg_temp.status_and_note(44)],
  array['edited', 'draft Edited', 'sent', 'sent Side door'],
  'Given the API version from before this change, when it calls documents.edit_invoice or documents.send_invoice with three arguments, then it saves as before'
);

select * from finish();
rollback;
