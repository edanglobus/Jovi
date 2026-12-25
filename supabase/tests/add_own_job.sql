-- B435 acceptance: a tech adds a job (jobs.add_own_job), the customer it joins or makes, and who may.
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
-- What the tech reads afterwards is in apps/api own-jobs.routes.db.test.ts, on a real database.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Short ids: u('a', '1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8435-' || rpad(to_hex(ascii(kind)), 4, '0') || lpad(n, 8, '0'))::uuid
$$;

-- Lock Pros (1): Olive (1) owns it, Mia (4) sees every job, Ann (2) and Dan (3) are techs, Pat (6) is
-- a tech whose role has no job.add_own. Bob Locks (2): Bob (5) owns it, Ann is a tech there too.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n::text), '+1555435000' || n, now() from generate_series(1, 6) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555435000' || n, nm
    from unnest(array['1', '2', '3', '4', '5', '6'],
                array['Olive', 'Ann', 'Dan', 'Mia', 'Bob', 'Pat']) as t(n, nm);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('b', '1'), 'Lock Pros', 'America/Chicago', 40),
  (pg_temp.u('b', '2'), 'Bob Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('f', '11'), pg_temp.u('b', '1'), 'owner', 'Owner'),
  (pg_temp.u('f', '12'), pg_temp.u('b', '1'), 'technician', 'Technician'),
  (pg_temp.u('f', '13'), pg_temp.u('b', '1'), 'office', 'Office'),
  (pg_temp.u('f', '14'), pg_temp.u('b', '1'), 'helper', 'Helper'),
  (pg_temp.u('f', '21'), pg_temp.u('b', '2'), 'owner', 'Owner'),
  (pg_temp.u('f', '22'), pg_temp.u('b', '2'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', b), pg_temp.u('f', b || '1'), key
    from unnest(array['1', '2']) b, identity.permissions
  union all
  select pg_temp.u('b', b), pg_temp.u('f', b || '2'), k
    from unnest(array['1', '2']) b,
         unnest(array['job.accept', 'job.update_status', 'job.close', 'job.add_own']) k
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '13'), 'job.view_all'
  union all
  select pg_temp.u('b', '1'), pg_temp.u('f', '14'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u('b', b), pg_temp.u('a', who), pg_temp.u('f', r)
    from (values ('1', '1', '11'), ('1', '2', '12'), ('1', '3', '12'), ('1', '4', '13'),
                 ('1', '6', '14'), ('2', '5', '21'), ('2', '2', '22')) v(b, who, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.u('d', b), pg_temp.u('b', b), 'rekey', 'Rekey', 'key', 60
    from unnest(array['1', '2']) b;

grant usage on schema extensions to jovi_api;

-- A query's answer run as the API for `person` (null: no caller, as the queue worker), or
-- {sqlstate} when it fails (a missing function too), so one red line does not stop the plan.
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

-- The same as the database owner: for rows of a table that is not there yet.
create function pg_temp.peek(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- `person` adds job `n` in Lock Pros. Named arguments, so their order is free.
create function pg_temp.add(person text, n text, phone text, name text default null,
  email text default null, scheduled timestamptz default null, allow boolean default false,
  business text default '1', job_type text default '1', place jsonb default null)
returns jsonb language sql as $$
  select pg_temp.api(person, format(
    'select jobs.add_own_job(new_id => %L, business => %L, customer_phone => %L,
       customer_name => %L, customer_email => %L, job_address => %L, job_type => %L,
       scheduled => %L::timestamptz, quoted_cents => null, job_notes => %L, fields => %L,
       allow_open_job => %L, place => %L::jsonb)',
    pg_temp.u('e', n), pg_temp.u('b', business), phone, name, email, '1 Typed St',
    pg_temp.u('d', job_type), scheduled, 'Gate 42', '{"color": "red"}', allow, place))
$$;

-- A customer of Lock Pros, as the owner saved them.
create function pg_temp.customer(n text, phone text, name text, email text, address text)
returns void language sql as $$
  insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
  values (pg_temp.u('c', n), pg_temp.u('b', '1'), phone, name, email, address, 1)
$$;
create function pg_temp.customer_now(phone text) returns text language sql as $$
  select concat_ws('|', coalesce(c.name, '-'), coalesce(c.email, '-'), coalesce(c.last_address, '-'),
                   c.job_count)
    from customers.customers c
   where c.business_id = pg_temp.u('b', '1') and c.phone = customer_now.phone and c.deleted_at is null
$$;
-- A job the owner sent, held by `tech` (null: nobody).
create function pg_temp.sent(n text, customer text, tech text) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.u('e', n), pg_temp.u('b', '1'), pg_temp.u('c', customer), pg_temp.u('d', '1'),
          n || ' Main St', pg_temp.u('a', '1'), case when tech is null then 'new' else 'accepted' end,
          pg_temp.u('a', tech))
$$;

-- Adding

create temp table ann_added as
  select pg_temp.add('2', '101', '+15554359001', 'Tom', 'tom@example.com') as answer;
select results_eq(
  $$select a.answer ->> 'outcome', j.status, j.tech_id, j.created_by, j.accepted_at is not null,
           j.business_id, j.urgent, j.duration_minutes::int
      from ann_added a left join jobs.jobs j on j.id = pg_temp.u('e', '101')$$,
  $$values ('created', 'accepted', pg_temp.u('a', '2'), pg_temp.u('a', '2'), true, pg_temp.u('b', '1'),
            false, 60)$$,
  'Given a tech of B, when they add a job for B, then it is B''s job, accepted, held by that tech'
);
select results_eq(
  $$select e.from_status, e.to_status, e.user_id,
           (select count(*)::int from dispatch.job_offers o where o.job_id = e.job_id)
      from jobs.job_events e where e.job_id = pg_temp.u('e', '101')$$,
  $$values (null::text, 'accepted', pg_temp.u('a', '2'), 0)$$,
  'Given the save works, then the job''s timeline has one event, accepted, by that tech, and there is no offer'
);
select is(
  (select format('%s|%s', answer #>> '{job,customer_id}', answer ? 'customer') from ann_added),
  '00000000-0000-0000-0000-000000000000|f',
  'Given the add answer, then the customer id is all zeros and there is no customer'
);
select is(
  pg_temp.add('2', '102', '+15554359002') ->> 'outcome',
  'created',
  'Given the tech has a job at that time, then the new one saves with no warning'
);
select results_eq(
  $$select pg_temp.add('2', '103', '+15554359003', scheduled => now() - interval '5 minutes 1 second') ->> 'outcome',
           pg_temp.add('2', '104', '+15554359003', job_type => '2') ->> 'outcome',
           pg_temp.peek($q$select to_jsonb(count(*)) from jobs.jobs
                            where id in (pg_temp.u('e', '103'), pg_temp.u('e', '104'))$q$),
           pg_temp.customer_now('+15554359003')$$,
  $$values ('scheduled_in_past', 'unknown_job_type', '0'::jsonb, null::text)$$,
  'Given a job type of another business or a start more than 5 minutes ago, then nothing is saved, no customer either'
);
select results_eq(
  $$select pg_temp.add('2', '105', '+15554359005',
                       place => '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}')
             ->> 'outcome',
           pg_temp.peek($q$select jsonb_agg(p.city || ' ' || p.postal_code) from jobs.job_places p
                            where p.job_id in (pg_temp.u('e', '105'), pg_temp.u('e', '101'))$q$)$$,
  $$values ('created', '["Brooklyn 11215"]'::jsonb)$$,
  'Given a picked suggestion, then the job has its place; with none it has no place'
);

-- The owner's customer

select is(
  pg_temp.customer_now('+15554359001'),
  'Tom|tom@example.com|1 Typed St|1',
  'Given a new phone, then B has a new customer with the typed name, address and email'
);
select pg_temp.customer('1', '+15554359011', 'Sally', 'sally@example.com', '9 Saved Rd');
create temp table known as select pg_temp.add('2', '111', '+15554359011', 'Tom', 'tom@example.com');
select results_eq(
  $$select pg_temp.customer_now('+15554359011'), j.customer_id, j.address
      from (values (1)) one left join jobs.jobs j on j.id = pg_temp.u('e', '111')$$,
  $$values ('Sally|sally@example.com|9 Saved Rd|2', pg_temp.u('c', '1'), '1 Typed St')$$,
  'Given the phone is B''s customer with a name, address and email, then the job joins them, all three stay, and the job keeps the typed address'
);
select pg_temp.customer('2', '+15554359012', null, 'sally@example.com', null);
select pg_temp.customer('3', '+15554359013', 'Sally', null, '9 Saved Rd');
create temp table filled as
  select pg_temp.add('2', '112', '+15554359012', 'Tom', 'tom@example.com'),
         pg_temp.add('2', '113', '+15554359013', 'Tom', 'tom@example.com') as second;
select results_eq(
  $$select pg_temp.customer_now('+15554359012'), pg_temp.customer_now('+15554359013')$$,
  $$values ('Tom|sally@example.com|1 Typed St|2', 'Sally|tom@example.com|9 Saved Rd|2')$$,
  'Given that customer has no name or no email, then the typed one fills it'
);

-- Sent again

select results_eq(
  $$select a ->> 'outcome', a -> 'job' = (select answer -> 'job' from ann_added),
           pg_temp.customer_now('+15554359001')
      from pg_temp.add('2', '101', '+15554359001', 'Other', 'other@example.com') a$$,
  $$values ('existing', true, 'Tom|tom@example.com|1 Typed St|1')$$,
  'Given the same id is sent twice, then both answers hold the same job and the customer counts one'
);
select pg_temp.sent('120', '1', '3');
select pg_temp.sent('121', '1', '2');
select results_eq(
  $$select pg_temp.add('2', '120', '+15554359020'), pg_temp.add('2', '121', '+15554359020'),
           pg_temp.add('2', '101', '+15554359001', business => '2', job_type => '2')$$,
  $$values ('{"outcome": "id_taken"}'::jsonb, '{"outcome": "id_taken"}'::jsonb, '{"outcome": "id_taken"}'::jsonb)$$,
  'Given the id of a job of someone else, one the owner sent, or one of another business, then id taken and nothing more'
);

-- An open job for that phone (Dan's 120 and Ann's 121 and 111 are Sally's)

select is(
  pg_temp.add('2', '122', '+15554359011'),
  jsonb_build_object('outcome', 'open_job_exists', 'open_job_ids',
    (select jsonb_agg(id order by created_at, id) from jobs.jobs
      where id in (pg_temp.u('e', '111'), pg_temp.u('e', '121')))),
  'Given this tech holds an open job for that phone, then it names only the caller''s own open jobs'
);
select pg_temp.customer('4', '+15554359014', 'Sally', null, null);
select pg_temp.sent('123', '4', '3');
select is(
  (pg_temp.add('2', '124', '+15554359014') - 'job'),
  '{"outcome": "created"}'::jsonb,
  'Given another tech holds an open job for that phone, then the add works and nothing in the answer says so'
);

-- Reads

-- Olive adds one herself: she sees customers, so nothing is hidden from her.
create temp table olive_added as
  select pg_temp.add('1', '130', '+15554359011', 'Typed', allow => true) as answer;
select results_eq(
  $$select v #>> '{customer,name}', v #>> '{job,customer_id}'
      from pg_temp.api('1', format('select jobs.work_view(%L, %L)', pg_temp.u('b', '1'),
                                   pg_temp.u('e', '130'))) v$$,
  $$select 'Sally', pg_temp.u('c', '1')::text$$,
  'Given an owner who adds a job this way, then their reads show the saved customer and the real customer id'
);
-- A sent invoice on Ann's added job (111) and on the one the owner sent her (121).
insert into documents.invoices (id, business_id, job_id, number, version, status, tax_basis_points,
                                subtotal_cents, tax_cents, total_cents, created_by)
  select pg_temp.u('e', '9' || n), pg_temp.u('b', '1'), pg_temp.u('e', n), 1000 + n::int, 1, 'draft', 0,
         9000, 0, 9000, pg_temp.u('a', '1')
    from unnest(array['111', '121']) n
   where exists (select 1 from jobs.jobs j where j.id = pg_temp.u('e', n));
set local session_replication_role = replica;
update documents.invoices 
   set status = 'sent', sent_at = now(), issued_on = current_date, business_name = 'Lock Pros',
       business_phone = '+15554350099', customer_name = 'Sally', job_address = '1 Typed St',
       business_address = '{"street": "9 Oak St", "unit": null, "city": "Austin", "region": "TX", "postal_code": "78701", "country": "US"}',
       sent_to = 'sally@example.com'
 where business_id = pg_temp.u('b', '1');
set local session_replication_role = origin;
create function pg_temp.may_read_pdf(person text, n text) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text, true);
  return documents.may_read_invoice('invoices',
    pg_temp.u('b', '1')::text || '/' || pg_temp.u('e', '9' || n)::text || '.pdf');
end
$$;
select results_eq(
  $$select pg_temp.may_read_pdf('1', '111'), pg_temp.may_read_pdf('2', '111'),
           pg_temp.may_read_pdf('2', '121')$$,
  $$values (true, false, true)$$,
  'Given an open job, when its invoice PDF is asked for, then the Storage policy refuses the tech who added it, not the owner, and not a tech on a job the owner sent'
);
select set_config('request.jwt.claims', '', true);

select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.u('a', '2'), 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table straight as
  select array_agg(right(id::text, 3) order by id) as ids from jobs.jobs
   where right(id::text, 3) in ('111', '121');
reset role;
select set_config('request.jwt.claims', '', true);
select is(
  (select ids from straight), array['121'],
  'Given a signed-in tech reads `jobs.jobs` straight, then a job they added is not there, one the owner sent is'
);

-- Permissions

select results_eq(
  $$select pg_temp.add('6', '140', '+15554359040') ->> 'sqlstate',
           pg_temp.add('5', '141', '+15554359040') ->> 'sqlstate',
           pg_temp.add('2', '142', '+15554359040', business => '2', job_type => '2') ->> 'outcome',
           pg_temp.customer_now('+15554359040')$$,
  $$values ('42501', '42501', 'created', null::text)$$,
  'Given a person without `job.add_own` or not in B, when they add for B, then it is refused and nothing is saved; an add for B''s neighbor leaves nothing here'
);
update identity.memberships set active = false
 where business_id = pg_temp.u('b', '1') and user_id = pg_temp.u('a', '3');
select results_eq(
  $$select pg_temp.add('3', '143', '+15554359043') ->> 'sqlstate', pg_temp.customer_now('+15554359043'),
           to_regprocedure('jobs.undo_own_job(uuid, uuid)') is not null$$,
  $$values ('42501', null::text, true)$$,
  'Given a tech B turned off, when they add, then it is refused and nothing is saved'
);
select results_eq(
  $$select pg_temp.api('2', format('select to_jsonb(1) from jobs.check_job_create(%L)', pg_temp.u('b', '1'))),
           pg_temp.api('6', format('select to_jsonb(1) from jobs.check_job_create(%L)', pg_temp.u('b', '1')))
             ->> 'sqlstate',
           pg_temp.api('2', format('select customers.save_for_job(%L, %L, null, null)', pg_temp.u('b', '1'),
                                   '+15554359044')) ->> 'sqlstate',
           pg_temp.api('2', format('select jobs.save_place(%L, %L, null)', pg_temp.u('b', '1'),
                                   pg_temp.u('e', '101'))) ->> 'sqlstate'$$,
  $$values ('1'::jsonb, '42501', '42501', '42501')$$,
  'Given the doors before a save, then they take `job.add_own` too, a person with neither action is refused, and the owner''s own saves stay closed to a tech'
);
select results_eq(
  $$select t.name, case when to_regclass(t.name) is null then 'missing'
             else coalesce((select string_agg(r, ',') from unnest(array['anon', 'authenticated', 'jovi_api']) r
                             where has_any_column_privilege(r, to_regclass(t.name), 'SELECT, INSERT, UPDATE')), 'none')
           end
      from (values ('jobs.tech_adds')) t(name)$$,
  $$values ('jobs.tech_adds', 'none')$$,
  'Given the table, then `authenticated` and `jovi_api` can''t read or write it'
);
select results_eq(
  $$select w.name, coalesce(
             (select string_agg(distinct coalesce(
                (select string_agg(r, ',') from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
                  where has_function_privilege(r, p.oid, 'EXECUTE')), 'none'), ';')
                from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.name), 'missing')
      from unnest(array['customers.fill_for_job', 'jobs.add_own_job', 'jobs.remove_added_job',
                        'jobs.undo_own_job', 'messaging.plan_job_added', 'messaging.tell_job_added',
                        'customers.lock_customer', 'customers.unfill_for_job',
                        'jobs.keep_saved_email', 'files.remove_job_files'])
           with ordinality w(name, at)
     order by w.at$$,
  $$values ('customers.fill_for_job', 'none'), ('jobs.add_own_job', 'jovi_api'),
           ('jobs.remove_added_job', 'none'), ('jobs.undo_own_job', 'jovi_api'),
           ('messaging.plan_job_added', 'none'), ('messaging.tell_job_added', 'jovi_api'),
           ('customers.lock_customer', 'none'), ('customers.unfill_for_job', 'none'),
           ('jobs.keep_saved_email', 'none'), ('files.remove_job_files', 'none')$$,
  'Given the inner functions, then nobody can run them; the API runs only the add, the undo and the notice'
);

-- Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B601)
select results_eq(
  $$select coalesce((select bool_or(has_function_privilege(r, p.oid, 'EXECUTE'))::text
                       from pg_proc p, unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r
                      where p.oid = to_regprocedure('jobs.is_own_note(jobs.jobs)')), 'missing'),
           pg_temp.api('2', 'select to_jsonb(jobs.is_own_note(null::jobs.jobs))') ->> 'sqlstate'$$,
  $$values ('false', '42501')$$,
  'Given a signed-in person or `jovi_api` at the database, when they call `jobs.is_own_note`, then it is refused'
);

select * from finish();
rollback;
