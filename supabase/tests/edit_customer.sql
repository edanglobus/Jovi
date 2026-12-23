-- B503 acceptance: the owner edits a customer. Spec: agent-os/specs/2026-12-23-0651-calendar-customers
-- Names the builder must match: customers.edit(business, customer, changes jsonb) with only the sent
-- keys name, phone, email and last_address; answers {outcome: edited, ...as customers.by_id},
-- phone_taken or not_found. Two edits at the same moment are in customer-edit.routes.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role, 'g' invoice.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8503-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1): Olive (1) owns it, Ann (2) is a tech, Vic (3) only sees customers, Eli (4) only
-- edits them. Bob Locks (2): Olive owns it too.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n::text), '+1555503000' || n, now() from generate_series(1, 5) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555503000' || n, nm
    from unnest(array['1', '2', '3', '4', '5'], array['Olive', 'Ann', 'Vic', 'Eli', 'Fay']) t(n, nm);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('b', '1'), 'Lock Pros', 'America/Chicago', 40),
  (pg_temp.u('b', '2'), 'Bob Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('f', '11'), pg_temp.u('b', '1'), 'owner', 'Owner'),
  (pg_temp.u('f', '12'), pg_temp.u('b', '1'), 'technician', 'Technician'),
  (pg_temp.u('f', '13'), pg_temp.u('b', '1'), 'viewer', 'Viewer'),
  (pg_temp.u('f', '14'), pg_temp.u('b', '1'), 'editor', 'Editor'),
  (pg_temp.u('f', '21'), pg_temp.u('b', '2'), 'owner', 'Owner');
-- Joined with the catalog, so a key that is not there yet fails its own line, not the whole file.
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', b), pg_temp.u('f', b || '1'), key
    from unnest(array['1', '2']) b, identity.permissions
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', v.r), p.key
    from (values ('12', 'job.accept'), ('12', 'job.update_status'), ('12', 'job.close'),
                 ('12', 'job.add_own'), ('13', 'customer.view'), ('14', 'customer.edit')) v(r, k)
    join identity.permissions p on p.key = v.k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u('b', b), pg_temp.u('a', who), pg_temp.u('f', r)
    from (values ('1', '1', '11'), ('1', '2', '12'), ('1', '3', '13'), ('1', '4', '14'),
                 ('2', '1', '21')) v(b, who, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  values (pg_temp.u('d', '1'), pg_temp.u('b', '1'), 'rekey', 'Rekey', 'key', 60);

-- 1 to 8 are Lock Pros' (6 erased, 7 deleted with the phone still there), 9 is Bob Locks'.
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count, deleted_at)
  select pg_temp.u('c', n), pg_temp.u('b', b), phone, name, email, address, 1, gone
    from (values
      ('1', '1', '+15555031001', 'Carla', 'carla@example.com', '1 Main St', null::timestamptz),
      ('2', '1', '+15555031002', 'Dana', 'dana@example.com', '2 Main St', null),
      ('3', '1', '+15555031003', 'Gil', 'gil@example.com', '3 Main St', null),
      ('4', '1', '+15555031004', 'Hana', 'hana@example.com', '4 Main St', null),
      ('5', '1', '+15555031005', 'Ivan', 'ivan@example.com', '5 Main St', null),
      ('6', '1', null, null, null, null, now()),
      ('7', '1', '+15555031007', 'Joan', null, '7 Main St', now()),
      ('8', '1', '+15555031008', 'Kim', 'kim@example.com', '8 Main St', null),
      ('9', '2', '+15555031009', 'Lea', null, '9 Main St', null)
    ) v(n, b, phone, name, email, address, gone);

grant usage on schema extensions to jovi_api;

-- A query's answer run as the API for `person` (null: no caller), or {sqlstate} when it fails (a
-- missing function too), so one red line does not stop the plan.
create function pg_temp.api(person text, statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims',
    case when person is null then ''
         else json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text end, true);
  set local role jovi_api;
  execute statement into result;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
exception when others then
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;
create function pg_temp.edit(person text, customer uuid, changes jsonb, business text default '1')
returns jsonb language sql as $$
  select pg_temp.api(person, format('select customers.edit(%L, %L, %L::jsonb)',
                                    pg_temp.u('b', business), customer, changes))
$$;
create function pg_temp.outcome(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'outcome', answer ->> 'sqlstate')
$$;
-- "name|phone|email|address", '-' for null.
create function pg_temp.saved(customer uuid) returns text language sql as $$
  select concat_ws('|', coalesce(c.name, '-'), coalesce(c.phone, '-'), coalesce(c.email, '-'),
                   coalesce(c.last_address, '-'))
    from customers.customers c where c.id = saved.customer
$$;
create function pg_temp.edits_logged(customer uuid) returns int language sql as $$
  select count(*)::int from audit.log l
   where l.table_name = 'customers.customers' and l.row_id = edits_logged.customer
     and l.action = 'customers.customers.update'
$$;

-- Who may

select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.u('a', '5'), 'role', 'authenticated')::text, true);
select identity.create_business(pg_temp.u('b', '3'), 'Fresh Locks', 'America/Chicago', null);
select set_config('request.jwt.claims', '', true);
select results_eq(
  $$select bool_or(r.key = 'owner' and rp.permission_key = 'customer.edit'),
           bool_or(r.key <> 'owner' and rp.permission_key = 'customer.edit')
      from identity.roles r join identity.role_permissions rp on rp.role_id = r.id
     where r.business_id = pg_temp.u('b', '3')$$,
  $$values (true, false)$$,
  'Given a new business, when its roles are read, then only the owner role has customer.edit'
);
select is(
  (select array_agg(role::text order by role::text)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) role
    where has_function_privilege(role, to_regprocedure('customers.edit(uuid,uuid,jsonb)')::oid, 'EXECUTE')),
  array['jovi_api'],
  'Given the migration, when it ran, then only jovi_api may call customers.edit'
);
create temp table refused as
  select pg_temp.outcome(pg_temp.edit('2', pg_temp.u('c', '1'), '{"name": "X"}')) as tech,
         pg_temp.outcome(pg_temp.edit('3', pg_temp.u('c', '1'), '{"name": "X"}')) as viewer,
         pg_temp.outcome(pg_temp.edit('4', pg_temp.u('c', '1'), '{"name": "X"}')) as editor,
         pg_temp.outcome(pg_temp.edit('2', pg_temp.u('c', '1'), '{"phone": "+15555031002"}')) as tech_known,
         pg_temp.saved(pg_temp.u('c', '1')) as after;
select results_eq(
  'select * from refused',
  $$values ('42501', '42501', '42501', '42501', 'Carla|+15555031001|carla@example.com|1 Main St')$$,
  'Given a tech, or a person without both customer.edit and customer.view, when they edit a customer, then they are refused, for a known phone too'
);

-- What is saved

create temp table one_field as
  select pg_temp.edit('1', pg_temp.u('c', '1'), '{"email": "new@example.com"}') as a;
select results_eq(
  $$select a ->> 'outcome', pg_temp.saved(pg_temp.u('c', '1')) from one_field$$,
  $$values ('edited', 'Carla|+15555031001|new@example.com|1 Main St')$$,
  'Given an owner, when they edit one field, then only that field changes'
);
select is(
  (select a - 'outcome' from one_field),
  pg_temp.api('1', format('select customers.by_id(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('c', '1'))) - 'outcome',
  'Given an edit, when it answers, then it is the customer as customers.by_id reads them'
);
create temp table all_fields as
  select pg_temp.edit('1', pg_temp.u('c', '1'), '{"name": " Carla Ruiz ", "phone": "+15555031101",
    "email": "ruiz@example.com", "last_address": "11 New St"}') as a;
select results_eq(
  $$select a ->> 'outcome', pg_temp.saved(pg_temp.u('c', '1')) from all_fields$$,
  $$values ('edited', 'Carla Ruiz|+15555031101|ruiz@example.com|11 New St')$$,
  'Given an owner, when they edit a name, phone, email and address, then all are saved'
);
select results_eq(
  $$select l.actor_user_id, l.after - 'updated_at', l.before - 'updated_at' from audit.log l
     where l.row_id = pg_temp.u('c', '1') and l.action = 'customers.customers.update'
       and 'phone' = any (l.changed_columns)$$,
  $$select pg_temp.u('a', '1'), c.v, c.v
      from (select '{"name": "changed", "phone": "changed", "email": "changed", "last_address": "changed"}'::jsonb) c(v)$$,
  'Given an edit, when the audit log is read, then it names the fields without the values'
);
create temp table emptied as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '3'), '{"name": null, "email": null}')) as by_null,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '4'), '{"name": "  ", "last_address": ""}')) as by_blank;
select results_eq(
  $$select by_null, pg_temp.saved(pg_temp.u('c', '3')), by_blank, pg_temp.saved(pg_temp.u('c', '4')) from emptied$$,
  $$values ('edited', '-|+15555031003|-|3 Main St', 'edited', '-|+15555031004|hana@example.com|-')$$,
  'Given a name, email or address that was emptied, when it is saved, then it is null'
);

-- The phone

create temp table own_phone as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '2'),
           '{"name": "Dana", "phone": "+15555031002"}')) as outcome;
select results_eq(
  $$select outcome, pg_temp.edits_logged(pg_temp.u('c', '2')) from own_phone$$,
  $$values ('edited', 0)$$,
  'Given the customer''s own phone, when it is saved again, then it is fine and nothing is written'
);
create temp table taken as
  select pg_temp.edit('1', pg_temp.u('c', '2'), '{"name": "X", "phone": "+15555031005"}') as a;
select results_eq(
  $$select a, pg_temp.saved(pg_temp.u('c', '2')), pg_temp.saved(pg_temp.u('c', '5')),
           pg_temp.edits_logged(pg_temp.u('c', '2')) from taken$$,
  $$values ('{"outcome": "phone_taken"}'::jsonb, 'Dana|+15555031002|dana@example.com|2 Main St',
            'Ivan|+15555031005|ivan@example.com|5 Main St', 0)$$,
  'Given a phone another customer of the business has, when it is saved, then the answer is phone_taken and nothing changes'
);
create temp table freed as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '5'), '{"phone": "+15555031007"}')) as deleted_one,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '8'), '{"phone": "+15555031009"}')) as other_business;
select results_eq(
  $$select deleted_one, other_business, pg_temp.saved(pg_temp.u('c', '7')), pg_temp.saved(pg_temp.u('c', '9')) from freed$$,
  $$values ('edited', 'edited', 'Joan|+15555031007|-|7 Main St', 'Lea|+15555031009|-|9 Main St')$$,
  'Given a phone of a deleted customer or of another business, when it is saved, then it is free and that row stays'
);
create temp table after_erase as
  select pg_temp.outcome(pg_temp.api('1', format('select customers.erase(%L, %L)', pg_temp.u('b', '1'),
                                                 pg_temp.u('c', '4')))) as erased,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '3'), '{"phone": "+15555031004"}')) as took;
select results_eq(
  $$select erased, took, pg_temp.saved(pg_temp.u('c', '3')) from after_erase$$,
  $$values ('erased', 'edited', '-|+15555031004|-|3 Main St')$$,
  'Given a phone an erased customer had, when it is saved on another customer, then it is free'
);
create temp table gone as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '6'), '{"name": "Back", "phone": "+15555031106"}')) as erased,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '7'), '{"name": "Back"}')) as deleted,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '9'), '{"name": "Back"}')) as wrong_business,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '9'), '{"name": "Lea Ray"}', '2')) as right_business;
select results_eq(
  $$select g.*, pg_temp.saved(pg_temp.u('c', '6')), pg_temp.saved(pg_temp.u('c', '7')),
           pg_temp.saved(pg_temp.u('c', '9')) from gone g$$,
  $$values ('not_found', 'not_found', 'not_found', 'edited', '-|-|-|-', 'Joan|+15555031007|-|7 Main St',
            'Lea Ray|+15555031009|-|9 Main St')$$,
  'Given an erased or deleted customer, or an owner of two businesses who names the wrong one, when they edit, then it is not found and nothing comes back'
);

-- What stays as it was: Kim (8) has a done job with a sent invoice and a receipt page.

insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by)
  values (pg_temp.u('e', '80'), pg_temp.u('b', '1'), pg_temp.u('c', '8'), pg_temp.u('d', '1'), '8 Main St',
          pg_temp.u('a', '1'), 'done', pg_temp.u('a', '2'), 10000, 'cash', 'business', 40, 4000, 6000,
          now(), pg_temp.u('a', '2'));
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('g', '1'), pg_temp.u('b', '1'), pg_temp.u('e', '80'), 1001, 1, 'draft', 0,
          10000, 0, 10000, pg_temp.u('a', '1'));
insert into documents.invoice_lines (business_id, invoice_id, position, text, quantity, unit_cents, total_cents)
  values (pg_temp.u('b', '1'), pg_temp.u('g', '1'), 1, 'Rekey', 1, 10000, 10000);
update documents.invoices
   set status = 'sent', sent_at = now(), business_name = 'Lock Pros',
       business_address = '{"street": "9 Oak St", "unit": null, "city": "Austin", "region": "TX", "postal_code": "78701", "country": "US"}',
       customer_name = 'Kim', job_address = '8 Main St', sent_to = 'kim@example.com'
 where id = pg_temp.u('g', '1');

create function pg_temp.receipt() returns jsonb language sql as $$
  select pg_temp.api(null, format('select messaging.receipt_page(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('e', '80')))
$$;
create temp table papers as
  select pg_temp.receipt() as receipt,
         (select to_jsonb(i) from documents.invoices i where i.id = pg_temp.u('g', '1')) as invoice,
         (select to_jsonb(j) from jobs.jobs j where j.id = pg_temp.u('e', '80')) as job;
create temp table kim as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '8'), '{"name": "Kim Fox", "phone": "+15555031108",
    "email": "fox@example.com", "last_address": "88 New St"}')) as outcome;
select results_eq(
  $$select kim.outcome, to_jsonb(i) = p.invoice, i.sent_to, i.customer_name
      from kim, papers p, documents.invoices i where i.id = pg_temp.u('g', '1')$$,
  $$values ('edited', true, 'kim@example.com', 'Kim')$$,
  'Given a sent invoice, when the customer is edited, then the invoice does not change'
);
-- The name is compared apart: the page reads it live (customers.name_of), so a spelling fix shows.
select results_eq(
  $$select kim.outcome, p.receipt ->> 'outcome', pg_temp.receipt() - 'customerName' = p.receipt - 'customerName',
           to_jsonb(j) = p.job, pg_temp.receipt() ->> 'customerName'
      from kim, papers p, jobs.jobs j where j.id = pg_temp.u('e', '80')$$,
  $$values ('edited', 'found', true, true, 'Kim Fox')$$,
  'Given a done job with a receipt, when the customer is edited, then the job, its address and the receipt''s address and money do not change, and the receipt shows the new name'
);

-- Techs. Ann holds a job the owner sent, for Dana (2), and adds jobs herself (B435).

insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.u('e', '20'), pg_temp.u('b', '1'), pg_temp.u('c', '2'), pg_temp.u('d', '1'), '2 Main St',
          pg_temp.u('a', '1'), 'accepted', pg_temp.u('a', '2'));
create function pg_temp.contact(n text) returns jsonb language sql as $$
  select pg_temp.api('2', format('select jobs.work_view(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('e', n))) -> 'customer'
$$;
create function pg_temp.add(n text, phone text, name text, email text) returns text language sql as $$
  select pg_temp.outcome(pg_temp.api('2', format(
    'select jobs.add_own_job(new_id => %L, business => %L, customer_phone => %L, customer_name => %L,
       customer_email => %L, job_address => %L, job_type => %L, scheduled => null, quoted_cents => null,
       job_notes => null, fields => %L, allow_open_job => true, place => null)',
    pg_temp.u('e', n), pg_temp.u('b', '1'), phone, name, email, '1 Typed St', pg_temp.u('d', '1'), '{}')))
$$;
create function pg_temp.undo(n text) returns text language sql as $$
  select pg_temp.outcome(pg_temp.api('2', format('select jobs.undo_own_job(business => %L, job => %L)',
                                                 pg_temp.u('b', '1'), pg_temp.u('e', n))))
$$;
create function pg_temp.customer_of(n text) returns uuid language sql as $$
  select j.customer_id from jobs.jobs j where j.id = pg_temp.u('e', n)
$$;

create temp table called as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.u('c', '2'), '{"phone": "+15555031102"}')) as outcome;
select results_eq(
  $$select outcome, pg_temp.contact('20') ->> 'phone' from called$$,
  $$values ('edited', '+15555031102')$$,
  'Given a tech on an open job the owner sent, when the owner edits the phone, then the tech sees the new phone'
);

-- 30 is for a phone the business knew (Ivan, 5), 31 for a new one. The tech typed the same on both.
create temp table two_adds as
  select pg_temp.add('30', '+15555031007', 'Tom', 'tom@example.com') as known,
         pg_temp.add('31', '+15555031031', 'Tom', 'tom@example.com') as new;
create temp table two_edits as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.customer_of('30'), '{"name": "Real", "email": "real@example.com"}')) as known,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.customer_of('31'), '{"name": "Real", "email": "real@example.com"}')) as new;
select results_eq(
  $$select e.known, e.new, pg_temp.contact('30') - 'phone', pg_temp.contact('31') - 'phone' from two_edits e$$,
  $$select 'edited', 'edited', c.v, c.v from (select '{"name": "Tom", "email": "tom@example.com"}'::jsonb) c(v)$$,
  'Given jobs a tech added for a known and a new phone, when the owner edits both customers, then the tech sees the same as before on both: what they typed'
);

-- The tech undoes the add after the owner's edit: what the owner saved is the owner's now.
create temp table undo_adds as
  select pg_temp.add('32', '+15555031032', 'Tom', 'tom@example.com') as a,
         pg_temp.add('33', '+15555031033', 'Tom', 'tom@example.com') as b,
         pg_temp.add('34', '+15555031034', 'Tom', 'tom@example.com') as c;
create temp table undo_ids as
  select pg_temp.customer_of('32') as same, pg_temp.customer_of('33') as phone, pg_temp.customer_of('34') as other;
create temp table undo_edits as
  select pg_temp.outcome(pg_temp.edit('1', same, '{"name": "Tom", "email": "tom@example.com", "last_address": "1 Typed St"}')) as same,
         pg_temp.outcome(pg_temp.edit('1', phone, '{"phone": "+15555031133"}')) as phone,
         pg_temp.outcome(pg_temp.edit('1', other, '{"name": "Thomas"}')) as other
    from undo_ids;
create temp table undone as
  select pg_temp.undo('32') as same, pg_temp.undo('33') as phone, pg_temp.undo('34') as other;
select results_eq(
  $$select e.same, u.same, pg_temp.saved(i.same), c.deleted_at is null
      from undo_edits e, undone u, undo_ids i join customers.customers c on c.id = i.same$$,
  $$values ('edited', 'undone', 'Tom|+15555031032|tom@example.com|1 Typed St', true)$$,
  'Given an owner who saved the same name, email and address a tech typed, when the tech undoes the add, then they stay'
);
select results_eq(
  $$select e.phone, u.phone, c.phone, c.deleted_at is null
      from undo_edits e, undone u, undo_ids i join customers.customers c on c.id = i.phone$$,
  $$values ('edited', 'undone', '+15555031133', true)$$,
  'Given an owner who edited only the phone of a customer a tech''s add made, when the tech undoes the add, then the customer stays with that phone'
);
select results_eq(
  $$select e.other, u.other, pg_temp.saved(i.other), c.deleted_at is null
      from undo_edits e, undone u, undo_ids i join customers.customers c on c.id = i.other$$,
  $$values ('edited', 'undone', 'Thomas|+15555031034|-|-', true)$$,
  'Given an owner who changed the name a tech typed, when the tech undoes the add, then the owner''s name stays and what only the tech typed goes'
);

-- Two adds hold typed values: the undo of one refills an empty field from the other. Not with what the
-- owner changed or cleared. Per field: 'cleared' has it emptied, 'changed' has the owner's value.
create temp table refills as
  select f.*, pg_temp.add(f.n || '0', f.phone || '0', 'Tom', 'tom@example.com') as cleared_first,
         pg_temp.add(f.n || '1', f.phone || '1', 'Tom', 'tom@example.com') as changed_first
    from (values ('name', '40', '+1555503204', 'Real'), ('last_address', '41', '+1555503205', '5 Real St'),
                 ('email', '42', '+1555503206', 'real@example.com')) f(field, n, phone, value);
create temp table refill_edits as
  select r.field, pg_temp.outcome(pg_temp.edit('1', pg_temp.customer_of(r.n || '0'), jsonb_build_object(r.field, null))) as cleared,
         pg_temp.outcome(pg_temp.edit('1', pg_temp.customer_of(r.n || '1'), jsonb_build_object(r.field, r.value))) as changed
    from refills r;
-- The later add fills only what is empty; its undo empties that again.
create temp table refill_adds as
  select r.field, pg_temp.add(r.n || '5', r.phone || '0', 'Tim', 'tim@example.com') as cleared,
         pg_temp.add(r.n || '6', r.phone || '1', 'Tim', 'tim@example.com') as changed
    from refills r;
create temp table refill_filled as
  select r.field, pg_temp.saved(pg_temp.customer_of(r.n || '0')) as cleared from refills r;
create temp table refill_undone as
  select r.field, pg_temp.undo(r.n || '5') as cleared, pg_temp.undo(r.n || '6') as changed from refills r;
create function pg_temp.refilled(field text) returns text[] language sql as $$
  select array[e.cleared, e.changed, f.cleared, u.cleared, u.changed,
               pg_temp.saved(pg_temp.customer_of(r.n || '0')), pg_temp.saved(pg_temp.customer_of(r.n || '1'))]
    from refills r join refill_edits e using (field) join refill_filled f using (field)
    join refill_undone u using (field)
   where r.field = refilled.field
$$;
select is(
  pg_temp.refilled('name'),
  array['edited', 'edited', 'Tim|+15555032040|tom@example.com|1 Typed St', 'undone', 'undone',
        '-|+15555032040|tom@example.com|1 Typed St', 'Real|+15555032041|tom@example.com|1 Typed St'],
  'Given a name the owner cleared or changed, when a later add is undone, then the name an older add typed does not come back'
);
select is(
  pg_temp.refilled('last_address'),
  array['edited', 'edited', 'Tom|+15555032050|tom@example.com|1 Typed St', 'undone', 'undone',
        'Tom|+15555032050|tom@example.com|-', 'Tom|+15555032051|tom@example.com|5 Real St'],
  'Given an address the owner cleared or changed, when a later add is undone, then the address an older add typed does not come back'
);
select is(
  pg_temp.refilled('email'),
  array['edited', 'edited', 'Tom|+15555032060|tim@example.com|1 Typed St', 'undone', 'undone',
        'Tom|+15555032060|-|1 Typed St', 'Tom|+15555032061|real@example.com|1 Typed St'],
  'Given an email the owner cleared or changed, when a later add is undone, then the email an older add typed does not come back'
);

-- 50 is from before the owner's save; 51 and 52 came after it.
create temp table late_first as select pg_temp.add('50', '+15555032070', 'Tom', 'tom@example.com') as a;
create temp table late_edit as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.customer_of('50'), '{"name": null, "email": null, "last_address": null}')) as outcome;
create temp table late_adds as
  select pg_temp.add('51', '+15555032070', 'Tim', 'tim@example.com') as a,
         pg_temp.add('52', '+15555032070', 'Tia', 'tia@example.com') as b;
create temp table late_undone as select pg_temp.undo('51') as outcome;
select results_eq(
  $$select e.outcome, u.outcome, pg_temp.saved(pg_temp.customer_of('50')) from late_edit e, late_undone u$$,
  $$values ('edited', 'undone', 'Tia|+15555032070|tia@example.com|1 Typed St')$$,
  'Given two adds made after the owner cleared the fields, when the first is undone, then the second one''s values fill them'
);

-- 55 is from before the owner's save, but its tech typed a new email at the close, after it.
create temp table close_first as select pg_temp.add('55', '+15555032080', 'Tom', 'tom@example.com') as a;
create temp table close_edit as
  select pg_temp.outcome(pg_temp.edit('1', pg_temp.customer_of('55'), '{"name": null, "email": null}')) as outcome;
create temp table close_add as select pg_temp.add('56', '+15555032080', 'Tim', 'tim@example.com') as a;
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '55');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', '55');
update jobs.jobs
   set status = 'done', amount_cents = 10000, payment_method = 'cash', paid_to = 'tech', tech_percent = 40,
       tech_share_cents = 4000, business_share_cents = 6000, closed_at = now(), closed_by = tech_id
 where id = pg_temp.u('e', '55');
create temp table close_email as
  select pg_temp.outcome(pg_temp.api('2', format('select jobs.save_customer_email(%L, %L, %L)',
           pg_temp.u('b', '1'), pg_temp.u('e', '55'), 'late@example.com'))) as outcome;
create temp table close_undone as select pg_temp.undo('56') as outcome;
select results_eq(
  $$select e.outcome, m.outcome, u.outcome, pg_temp.saved(pg_temp.customer_of('55'))
      from close_edit e, close_email m, close_undone u$$,
  $$values ('edited', 'saved', 'undone', '-|+15555032080|late@example.com|1 Typed St')$$,
  'Given a tech typed a new email at the close, after the owner cleared it, when another add is undone, then the new email fills it and the old name stays away'
);

select * from finish();
rollback;
