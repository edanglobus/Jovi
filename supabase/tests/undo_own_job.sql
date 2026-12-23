-- B435 acceptance: undo of a job a tech added (jobs.undo_own_job) and what is left behind.
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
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

create function pg_temp.undo(person text, n text) returns text language sql as $$
  select coalesce(a ->> 'outcome', a ->> 'sqlstate')
    from pg_temp.api(person, format('select jobs.undo_own_job(business => %L, job => %L)',
                                    pg_temp.u('b', '1'), pg_temp.u('e', n))) a
$$;
-- Makes an added job `seconds` old: now() stands still in one transaction.
create function pg_temp.age(n text, seconds integer) returns void language plpgsql as $$
begin
  update jobs.jobs set created_at = now() - make_interval(secs => seconds),
                       accepted_at = now() - make_interval(secs => seconds)
   where id = pg_temp.u('e', n);
  if exists (select 1 from information_schema.columns
              where table_schema = 'jobs' and table_name = 'tech_adds' and column_name = 'created_at') then
    execute 'update jobs.tech_adds set created_at = $1 where job_id = $2'
      using now() - make_interval(secs => seconds), pg_temp.u('e', n);
  end if;
end
$$;

-- Time

create temp table timed as
  select pg_temp.add('2', '201', '+15554359201') as a, pg_temp.add('2', '202', '+15554359202') as b;
select pg_temp.age('201', 19), pg_temp.age('202', 20);
select results_eq(
  $$select pg_temp.undo('2', '201'), pg_temp.undo('2', '202'),
           pg_temp.peek($q$select to_jsonb(deleted_at is null) from jobs.jobs
                            where id = pg_temp.u('e', '202')$q$)$$,
  $$values ('undone', 'too_late', 'true'::jsonb)$$,
  'Given an undo 19 seconds after the save, then it works; from 20 seconds on, it is too late and the job stays'
);

-- What is left

create temp table wiped as
  select pg_temp.add('2', '210', '+15554359210', 'Tom', 'tom@example.com',
                     place => '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6, "lng": -73.9}') as a;
create temp table wiped_undone as
  select pg_temp.undo('2', '210') as outcome,
         (select customer_id from jobs.jobs where id = pg_temp.u('e', '210')) as customer_id;
select results_eq(
  $$select w.outcome, j.deleted_at is not null, j.address, j.notes, j.custom_fields,
           (select count(*)::int from jobs.job_places p where p.job_id = pg_temp.u('e', '210'))
      from wiped_undone w left join jobs.jobs j on j.id = pg_temp.u('e', '210')$$,
  $$values ('undone', true, 'erased', null::text, '{}'::jsonb, 0)$$,
  'Given an undone job, then its row has no address, notes, custom fields or place'
);
select is(
  pg_temp.peek($$select jsonb_build_array(customer_name, customer_email, undone_at is not null)
                   from jobs.tech_adds where job_id = pg_temp.u('e', '210')$$),
  '[null, null, true]'::jsonb,
  'Given an undone job, then its row has no typed name and email'
);
select results_eq(
  $$select c.deleted_at is not null, c.phone, c.name, c.email, c.last_address
      from wiped_undone w left join customers.customers c on c.id = w.customer_id$$,
  $$values (true, null::text, null::text, null::text, null::text)$$,
  'Given the job made the customer and no other job uses them, then the customer is gone with their details'
);

-- B had the customer: one with everything, one with only an email (the add fills name and address).
select pg_temp.customer('1', '+15554359211', 'Sally', 'sally@example.com', '9 Saved Rd');
select pg_temp.customer('2', '+15554359212', null, 'sally@example.com', null);
create temp table had as
  select pg_temp.add('2', '211', '+15554359211', 'Tom', 'tom@example.com') as a,
         pg_temp.add('2', '212', '+15554359212', 'Tom', 'tom@example.com') as b;
select results_eq(
  $$select pg_temp.undo('2', '211'), pg_temp.customer_now('+15554359211'),
           pg_temp.undo('2', '212'), pg_temp.customer_now('+15554359212')$$,
  $$values ('undone', 'Sally|sally@example.com|9 Saved Rd|1', 'undone', '-|sally@example.com|-|1')$$,
  'Given B had the customer, then name, address, email and job count are as before the add'
);

-- The owner changes the name that the job filled.
select pg_temp.customer('3', '+15554359213', null, null, null);
create temp table changed as select pg_temp.add('2', '213', '+15554359213', 'Tom', 'tom@example.com') as a;
update customers.customers set name = 'Owner Name' where id = pg_temp.u('c', '3');
-- And makes another job for a customer that an add made.
create temp table shared as select pg_temp.add('2', '214', '+15554359214', 'Tom') as a;
create temp table owner_made as
  select pg_temp.api('1', format('select jobs.create_job(%L, %L, %L, %L, %L, %L, null, false, null, null, null, %L, true)',
    pg_temp.u('e', '215'), pg_temp.u('b', '1'), '+15554359214', 'Owner Name', '5 Owner St',
    pg_temp.u('d', '1'), '{}')) as a;
select results_eq(
  $$select pg_temp.undo('2', '213'), pg_temp.customer_now('+15554359213'),
           pg_temp.undo('2', '214'), pg_temp.customer_now('+15554359214')$$,
  $$values ('undone', 'Owner Name|-|-|1', 'undone', 'Owner Name|-|5 Owner St|1')$$,
  'Given the owner changed a field the job had filled, or made another job for that customer, then the owner''s value and the customer stay'
);

-- Two adds for one new phone: the first made the customer.
create temp table two_adds as
  select pg_temp.add('2', '216', '+15554359216', 'Tom') as a,
         pg_temp.add('2', '217', '+15554359216', 'Tim', allow => true) as b;
select results_eq(
  $$select pg_temp.undo('2', '216'), pg_temp.customer_now('+15554359216'),
           pg_temp.undo('2', '217'), pg_temp.customer_now('+15554359216')$$,
  $$values ('undone', 'Tim|-|1 Typed St|1', 'undone', null::text)$$,
  'Given two adds for one new phone, when the first is undone, then the customer has what the second typed; when both are undone, then the customer is gone'
);
create temp table three_adds as
  select pg_temp.add('2', '240', '+15554359240', 'Tom', 'tom@example.com') as a,
         pg_temp.add('3', '241', '+15554359240', null, 'tim@example.com', allow => true) as b,
         pg_temp.add('2', '242', '+15554359240', 'Tia', 'tia@example.com', allow => true) as c;
select results_eq(
  $$select pg_temp.undo('2', '240'), pg_temp.customer_now('+15554359240'),
           pg_temp.undo('3', '241'), pg_temp.customer_now('+15554359240'),
           pg_temp.undo('2', '242'), pg_temp.customer_now('+15554359240')$$,
  $$values ('undone', 'Tia|tim@example.com|1 Typed St|2', 'undone', 'Tia|tia@example.com|1 Typed St|1',
            'undone', null::text)$$,
  'Given three adds for one new phone, when they are undone one by one, then each empty field takes the oldest value typed on a job that is left'
);
create temp table same_name as select pg_temp.add('2', '218', '+15554359218', 'Tom') as a;
create temp table same_name_owner as
  select pg_temp.api('1', format('select jobs.create_job(%L, %L, %L, %L, %L, %L, null, false, null, null, null, %L, true)',
    pg_temp.u('e', '219'), pg_temp.u('b', '1'), '+15554359218', 'Tom', '1 Typed St',
    pg_temp.u('d', '1'), '{}')) as a;
select results_eq(
  $$select pg_temp.undo('2', '218'), pg_temp.customer_now('+15554359218')$$,
  $$values ('undone', 'Tom|-|1 Typed St|1')$$,
  'Given the owner typed the same name on their own job for that customer, then it stays after the undo'
);

-- The owner's call began before the add but waited for it: saved later, with the earlier time.
create temp table waited as select pg_temp.add('2', '243', '+15554359243', 'Tom') as a;
create temp table waited_owner as
  select pg_temp.api('1', format('select jobs.create_job(%L, %L, %L, %L, %L, %L, null, false, null, null, null, %L, true)',
    pg_temp.u('e', '244'), pg_temp.u('b', '1'), '+15554359243', 'Tom', '1 Typed St',
    pg_temp.u('d', '1'), '{}')) as a;
update jobs.jobs set created_at = now() - interval '1 second' where id = pg_temp.u('e', '244');
select results_eq(
  $$select pg_temp.undo('2', '243'), pg_temp.customer_now('+15554359243')$$,
  $$values ('undone', 'Tom|-|1 Typed St|1')$$,
  'Given the owner''s job for that customer began before the add but was saved after it, then the owner''s value stays after the undo'
);

-- The owner corrects the job's address in those seconds.
select pg_temp.customer('4', '+15554359245', null, 'sally@example.com', null);
create temp table moved as select pg_temp.add('2', '245', '+15554359245', 'Tom') as a;
update jobs.jobs set address = '7 Owner Rd' where id = pg_temp.u('e', '245');
select results_eq(
  $$select pg_temp.undo('2', '245'), pg_temp.customer_now('+15554359245'),
           pg_temp.peek($q$select to_jsonb(customer_address is null) from jobs.tech_adds
                            where job_id = pg_temp.u('e', '245')$q$)$$,
  $$values ('undone', '-|sally@example.com|-|1', 'true'::jsonb)$$,
  'Given the owner changed the job''s address since, when it is undone, then the typed address leaves the customer and the row'
);
select has_trigger('jobs', 'tech_adds', 'set_updated_at',
  'Given an undo writes on jobs.tech_adds, then updated_at follows');

-- An email someone saves since, on a job that is not newer than the add.
create function pg_temp.save_email(person text, n text, email text) returns text language sql as $$
  select coalesce(a ->> 'outcome', a ->> 'sqlstate')
    from pg_temp.api(person, format('select jobs.save_customer_email(%L, %L, %L)',
                                    pg_temp.u('b', '1'), pg_temp.u('e', n), email)) a
$$;
create function pg_temp.close(n text) returns void language sql as $$
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', n);
  update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', n);
  update jobs.jobs
     set status = 'done', amount_cents = 10000, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = 4000, business_share_cents = 6000,
         closed_at = now(), closed_by = tech_id
   where id = pg_temp.u('e', n)
$$;
select pg_temp.customer('5', '+15554359250', 'Sally', null, '9 Saved Rd');
select pg_temp.sent('250', '5', '3');
create temp table same_email as select pg_temp.add('2', '251', '+15554359250', 'Tom', 'tom@example.com') as a;
select results_eq(
  $$select pg_temp.save_email('1', '250', 'tom@example.com'), pg_temp.undo('2', '251'),
           pg_temp.customer_now('+15554359250')$$,
  $$values ('saved', 'undone', 'Sally|tom@example.com|9 Saved Rd|1')$$,
  'Given the owner saved the same email on an older job of that customer, when the add is undone, then the email stays'
);
select pg_temp.customer('6', '+15554359252', 'Sally', null, '9 Saved Rd');
create temp table closed_email as
  select pg_temp.add('2', '252', '+15554359252', 'Tom', 'tom@example.com') as a,
         pg_temp.add('3', '253', '+15554359252', 'Tim', allow => true) as b,
         pg_temp.add('3', '254', '+15554359252', 'Tim', allow => true) as c;
select pg_temp.close('253'), pg_temp.close('254');
select results_eq(
  $$select pg_temp.save_email('3', '254', 'tim@example.com'),
           pg_temp.peek($q$select to_jsonb(filled) from jobs.tech_adds where job_id = pg_temp.u('e', '252')$q$),
           pg_temp.save_email('3', '253', 'tom@example.com'),
           pg_temp.peek($q$select to_jsonb(filled) from jobs.tech_adds where job_id = pg_temp.u('e', '252')$q$),
           pg_temp.undo('2', '252'), pg_temp.customer_now('+15554359252')$$,
  $$values ('saved', '["email"]'::jsonb, 'saved', '[]'::jsonb, 'undone',
            'Sally|tom@example.com|9 Saved Rd|3')$$,
  'Given a tech closes another added job with an email, when it is the saved one, then an undo keeps it; another one changes nothing'
);

-- The customer is gone when the tech saves an email at the close.
create temp table gone as select pg_temp.add('2', '255', '+15554359255', 'Tom') as a;
select pg_temp.close('255');
update customers.customers set phone = null, name = null, last_address = null, deleted_at = now()
 where phone = '+15554359255';
select results_eq(
  $$select pg_temp.save_email('2', '255', 'tom@example.com'),
           pg_temp.peek($q$select to_jsonb(customer_email is null) from jobs.tech_adds
                            where job_id = pg_temp.u('e', '255')$q$)$$,
  $$values ('not_found', 'true'::jsonb)$$,
  'Given the customer was erased, when the tech saves an email on the job they added, then not found and no email is kept'
);

-- Files the tech put on the job in those seconds.
create temp table with_files as
  select pg_temp.add('2', '256', '+15554359256') as a, pg_temp.add('2', '257', '+15554359257') as b;
insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                               size_bytes, sha256, uploaded_by, state, finished_at)
  select pg_temp.u('9', n), pg_temp.u('b', '1'), pg_temp.u('e', job), 'photo', 'job-media', 'b435/' || n,
         'image/jpeg', 10, repeat('a', 64), pg_temp.u('a', '2'), state,
         case when state = 'ready' then now() end
    from (values ('1', '256', 'ready'), ('2', '256', 'pending'), ('3', '257', 'ready')) v(n, job, state);
select pg_temp.undo('2', '256');
select results_eq(
  $$select storage_path, deleted_at is not null from files.attachments
     where storage_path like 'b435/%' order by 1$$,
  $$values ('b435/1', true), ('b435/2', true), ('b435/3', false)$$,
  'Given files on the job, when it is undone, then they are deleted too; another job''s files stay'
);

-- Again

select results_eq(
  $$select pg_temp.undo('2', '211'), pg_temp.customer_now('+15554359211'), pg_temp.undo('2', '210'),
           pg_temp.add('2', '211', '+15554359211')$$,
  $$values ('undone', 'Sally|sally@example.com|9 Saved Rd|1', 'undone', '{"outcome": "id_taken"}'::jsonb)$$,
  'Given the same undo again, then it answers the same and nothing changes; the id can''t be added again'
);

-- Who and when

create temp table held as
  select pg_temp.add('2', '220', '+15554359220') as a, pg_temp.add('2', '221', '+15554359221') as b;
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '221');
select pg_temp.sent('222', '1', '2');
select results_eq(
  $$select pg_temp.undo('3', '220'), pg_temp.undo('2', '222'), pg_temp.undo('2', '299'),
           pg_temp.undo('2', '221')$$,
  $$values ('not_found', 'not_found', 'not_found', 'too_late')$$,
  'Given another tech of B, when they undo a job they did not add, or a job the owner sent, then not found; on the way, too late'
);
-- B514: a row lock leaves its transaction in xmax, so an unchanged one means the job was not locked.
-- Two calls at once are in own-jobs.routes.db.test.ts.
-- Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
-- Fresh jobs: a second lock in this transaction would leave no new mark.
select pg_temp.add('2', '223', '+15554359223'), pg_temp.sent('224', '1', '2');
create temp table lock_marks as
  select n, (select j.xmax::text from jobs.jobs j where j.id = pg_temp.u('e', n)) as mark
    from unnest(array['223', '224']) n;
create temp table not_theirs as select pg_temp.undo('3', '223') as a, pg_temp.undo('2', '224') as b;
select results_eq(
  $$select t.a, t.b, m.n, j.xmax::text = m.mark
      from not_theirs t, lock_marks m join jobs.jobs j on j.id = pg_temp.u('e', m.n) order by m.n$$,
  $$values ('not_found', 'not_found', '223', true), ('not_found', 'not_found', '224', true)$$,
  'Given a job the caller did not add, when they undo it, then not found and the job is never locked'
);
create temp table handed as
  select pg_temp.add('2', '230', '+15554359230') as a, pg_temp.add('2', '231', '+15554359231') as b,
         pg_temp.add('2', '232', '+15554359232') as c;
insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points, valid_days,
                            subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('b', '1'), pg_temp.u('e', '230'), 1001, 1, 'draft', 0, 30, 0, 0, 0, pg_temp.u('a', '2'));
insert into documents.invoices (business_id, job_id, number, version, status, tax_basis_points,
                                subtotal_cents, tax_cents, total_cents, created_by)
  values (pg_temp.u('b', '1'), pg_temp.u('e', '231'), 1001, 1, 'draft', 0, 0, 0, 0, pg_temp.u('a', '2'));
select pg_temp.api(null, format('select messaging.tell_job_added(%L, %L)', pg_temp.u('b', '1'),
                                pg_temp.u('e', '232')));
select results_eq(
  $$select pg_temp.undo('2', '230'), pg_temp.undo('2', '231'), pg_temp.undo('2', '232')$$,
  $$values ('too_late', 'too_late', 'too_late')$$,
  'Given an estimate or invoice on the job, or a notice that already went out, when it is undone, then too late'
);
update identity.memberships set active = false
 where business_id = pg_temp.u('b', '1') and user_id = pg_temp.u('a', '2');
select results_eq(
  $$select pg_temp.undo('2', '220'), pg_temp.undo('5', '220'),
           pg_temp.peek($q$select to_jsonb(deleted_at is null) from jobs.jobs
                            where id = pg_temp.u('e', '220')$q$)$$,
  $$values ('42501', '42501', 'true'::jsonb)$$,
  'Given a tech B turned off, or a person not in B, when they undo, then it is refused and the job stays'
);
select is(
  (select count(*)::int from audit.log l
    where l.business_id = pg_temp.u('b', '1') and l.actor_user_id = pg_temp.u('a', '2')
      and l.action = 'jobs.jobs.update' and l.row_id = pg_temp.u('e', '210')
      and l.after ->> 'address' = 'changed'),
  1,
  'Given an undo, then one audit row says who did it and shows the address only as "changed"'
);

select * from finish();
rollback;
