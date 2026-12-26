-- B564 acceptance in the database: one sent version per job, who may call the door
-- documents.unpaid_invoices, and both job lists called as the API version before this one does.
-- Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists
-- Rows, filter, money, pages and permissions run through the real routes in
-- apps/api/src/modules/jobs/adapters/db/jobs-table.repo.db.test.ts; the plan of the read is in
-- hot_query_plans.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000564' || tag)::uuid
$$;

-- Ann owns the business. Its one job was done yesterday for $95.00; its invoice of $102.84 is unpaid.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('a00'), '+15550056400', now());
insert into identity.users (id, phone, name) values (pg_temp.id('a00'), '+15550056400', 'Ann');
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('00a'), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551564001', 'Grace', '7 Cedar Ct', 1);

-- Written as they stand, triggers and keys off.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       scheduled_at, status, status_changed_at, closed_at, amount_cents,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents,
                       number, duration_minutes)
  values (pg_temp.id('c01'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e00'), '7 Cedar Ct',
          pg_temp.id('a00'), now() - interval '3 days', now() - interval '2 days', 'done', now(),
          now(), 9500, 'cash', 'business', 0, 0, 9500, 1001, 60);

create function pg_temp.add_invoice(tag text, version integer, status text, previous uuid)
returns text language plpgsql as $$
begin
  insert into documents.invoices (id, business_id, job_id, number, version, previous_version_id,
                                  status, tax_basis_points, subtotal_cents, tax_cents, total_cents,
                                  created_by, sent_at, business_name, sent_to)
  values (pg_temp.id(tag), pg_temp.id('00a'), pg_temp.id('c01'), 1042, version, previous, status, 825,
          9500, 784, 10284, pg_temp.id('a00'), now(), 'Key Pro', 'grace@example.com');
  return 'ok';
exception when unique_violation then
  return 'refused';
end
$$;

-- Index
select is(
  pg_temp.add_invoice('f01', 1, 'sent', null) || ',' || pg_temp.add_invoice('f02', 2, 'sent', pg_temp.id('f01'))
    || ',' || pg_temp.add_invoice('f03', 2, 'replaced', pg_temp.id('f01')),
  'ok,refused,ok',
  'Given a second `sent` version written for one job, then the database refuses it (a replaced one is fine)'
);
-- Without the index the second one is in: the lines below are about one unpaid invoice.
delete from documents.invoices where id = pg_temp.id('f02');
set local session_replication_role = origin;

-- Who may call it
select is(
  (select case when count(p.oid) = 0 then 'missing'
               else coalesce(string_agg(distinct r, ',' order by r)
                      filter (where has_function_privilege(r, p.oid, 'EXECUTE')), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
     left join pg_proc p on p.pronamespace = 'documents'::regnamespace and p.proname = 'unpaid_invoices'),
  'none',
  'Given a signed-in person or `jovi_api` at the database, when they call `documents.unpaid_invoices`, then it is refused'
);

-- The arguments of the version before: 22 for the list, 26 for the table, by place as the API sends them.
create function pg_temp.old_search() returns jsonb language sql as $$
  select jobs.search_jobs(pg_temp.id('00a'), null, null, null, null, null, null, null, null, null, null,
                          null, null, 25, null, null, null, null, null, null, null, null)
$$;
create function pg_temp.old_table() returns jsonb language sql as $$
  select jobs.jobs_table(pg_temp.id('00a'), null, null, null, null, null, null, null, null, null, null,
                         null, null, null, null, null, false, null, null, null, null, null, 25,
                         null, null, null)
$$;
-- The 28 of the version before B594 (waiting_of_last, last and null by default): an app that knows unpaid.
create function pg_temp.table_before_b594() returns jsonb language sql as $$
  select jobs.jobs_table(pg_temp.id('00a'), null, null, null, null, null, null, null, null, null, null,
                         null, null, null, null, null, false, null, null, null, null, null, 25,
                         null, null, null, null, true)
$$;
-- The 29 of the version before B745 (job_number, last and null by default).
create function pg_temp.table_before_b745() returns jsonb language sql as $$
  select jobs.jobs_table(pg_temp.id('00a'), null, null, null, null, null, null, null, null, null, null,
                         null, null, null, null, null, false, null, null, null, null, null, 25,
                         null, null, null, null, true, null)
$$;
-- One function per list, with the new arguments last: an overload would leave two doors.
create function pg_temp.arguments(fn text) returns text language sql as $$
  select string_agg(p.pronargs || ' arguments', ',') from pg_proc p
   where p.pronamespace = 'jobs'::regnamespace and p.proname = fn
$$;
grant usage on schema extensions to jovi_api;
select set_config('request.jwt.claims',
  jsonb_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
set local role jovi_api;

select is(
  pg_temp.arguments('search_jobs') || ': ' || (
    select concat_ws(' ', right(a #>> '{items,0,id}', 3), a #>> '{items,0,amount_cents}',
                     a #>> '{totals,0,jobs}', a #>> '{totals,0,amount_cents}')
      from pg_temp.old_search() a),
  '23 arguments: c01 9500 1 9500',
  'Given `jobs.search_jobs` called with the arguments of the version before, then it answers as before'
);
select is(
  pg_temp.arguments('jobs_table') || ': ' || (
    select concat_ws(' ', right(a #>> '{items,0,id}', 3), coalesce(a #>> '{items,0,needs_you}', 'can wait'),
                     a #>> '{items,0,place}', (a #>> '{groups,0,day}' = a #>> '{items,0,day}')::text,
                     a #>> '{groups,0,total_cents}', a #>> '{totals,paid_cents}',
                     a #>> '{totals,still_to_do_cents}', a ->> 'needs_you_jobs')
      from pg_temp.old_table() a),
  '30 arguments: c01 can wait 5 true 9500 9500 0 0',
  'Given `jobs.jobs_table` called with the arguments of the version before, then it answers as before'
);
-- Spec: agent-os/specs/2026-12-25-1830-web-estimate-waiting. This job has no estimate, so it is listed only
-- when the filter is off.
select is(
  pg_temp.arguments('jobs_table') || ': ' || (
    select concat_ws(' ', right(a #>> '{items,0,id}', 3), a #>> '{items,0,needs_you}',
                     a #>> '{groups,0,total_cents}', a #>> '{totals,unpaid_cents}',
                     a #>> '{totals,still_to_do_cents}', a ->> 'needs_you_jobs')
      from pg_temp.table_before_b594() a),
  '30 arguments: c01 unpaid 10284 10284 0 1',
  'Given `jobs.jobs_table` called with the arguments of the version before the estimate filter, then it answers as before'
);
-- Spec: agent-os/specs/2026-12-26-2140-may-have-worked (B745).
select is(
  pg_temp.arguments('jobs_table') || ': ' || (
    select concat_ws(' ', right(a #>> '{items,0,id}', 3), a #>> '{items,0,needs_you}',
                     a #>> '{totals,jobs}', a #>> '{totals,unpaid_cents}', a ->> 'needs_you_jobs')
      from pg_temp.table_before_b745() a),
  '30 arguments: c01 unpaid 1 10284 1',
  'Given `jobs.jobs_table` called with the arguments of the version before, then it answers as before, and there is one `jobs_table`'
);
-- Both lists show one row, so the app of the version before can read it whatever is added to it.
select is(
  (select (pg_temp.old_search() #> '{items,0}') ->> 'unpaid_invoice'),
  jsonb_build_object('id', pg_temp.id('f01'), 'number', 1042, 'total_cents', 10284)::text,
  'Given a job with a sent invoice, when it is listed, then its row holds that version''s id, number and total with tax'
);

reset role;
select * from finish();
rollback;
