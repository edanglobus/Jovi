-- B433 acceptance: a tech sees a job's customer only while the job is theirs and open.
-- Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close
-- jobs.sees_customer(job, see_customers) has no grants: it is asked here as the database owner,
-- with the caller's claims. see_customers is platform.my_business_ids_with('customer.view').
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Short ids: u('a','1') a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-433' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- Olive (1) owns A (business 1) and is a tech in B (2). Tim (2) is a tech in A. Bea (3) owns B.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555433' || lpad(n, 4, '0'), now() from unnest(array['1', '2', '3']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555433' || lpad(n, 4, '0'), nm
    from unnest(array['1', '2', '3'], array['Olive', 'Tim', 'Bea']) as t(n, nm);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('b', '1'), 'A Locks', 'America/Chicago', 40),
  (pg_temp.u('b', '2'), 'B Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.u('f', b || r), pg_temp.u('b', b), k, k
    from unnest(array['1', '2']) b, unnest(array['1', '2'], array['owner', 'technician']) as t(r, k);
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', b), pg_temp.u('f', b || '1'), key
    from unnest(array['1', '2']) b, identity.permissions
  union all
  select pg_temp.u('b', b), pg_temp.u('f', b || '2'), k
    from unnest(array['1', '2']) b, unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u('b', b), pg_temp.u('a', who), pg_temp.u('f', b || r)
    from (values ('1', '1', '1'), ('1', '2', '2'), ('2', '3', '1'), ('2', '1', '2')) v(b, who, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.u('d', b), pg_temp.u('b', b), 'rekey', 'Rekey', 'key', 60 from unnest(array['1', '2']) b;
insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  select pg_temp.u('c', b), pg_temp.u('b', b), '+1555433900' || b, 'Cara ' || b, 'Old', 1
    from unnest(array['1', '2']) b;

-- Job `n` of business b, walked to `st` for `tech` (null: nobody).
create function pg_temp.job(n text, b text, tech text, st text) returns void language plpgsql as $$
declare
  step text;
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.u('e', n), pg_temp.u('b', b), pg_temp.u('c', b), pg_temp.u('d', b), n || ' Main St',
          pg_temp.u('a', '1'));
  if tech is null then return; end if;
  update jobs.jobs set tech_id = pg_temp.u('a', tech), status = 'accepted' where id = pg_temp.u('e', n);
  foreach step in array array['on_the_way', 'arrived'] loop
    exit when st = 'accepted';
    update jobs.jobs set status = step where id = pg_temp.u('e', n);
    exit when st = step;
  end loop;
  if st = 'done' then
    update jobs.jobs set status = 'done', amount_cents = 6000, payment_method = 'cash', paid_to = 'tech',
           tech_percent = 40, tech_share_cents = 2400, business_share_cents = 3600,
           closed_at = now() - interval '1 minute', closed_by = tech_id
     where id = pg_temp.u('e', n);
  elsif st = 'canceled' then
    update jobs.jobs set status = 'canceled', closed_at = now() - interval '1 minute', closed_by = tech_id,
           cancel_reason = 'Called off' where id = pg_temp.u('e', n);
  end if;
end $$;
select pg_temp.job('101', '1', '2', 'accepted'), pg_temp.job('102', '1', '2', 'on_the_way'),
       pg_temp.job('103', '1', '2', 'arrived'), pg_temp.job('104', '1', '2', 'done'),
       pg_temp.job('105', '1', '2', 'canceled'), pg_temp.job('106', '1', '1', 'accepted'),
       pg_temp.job('107', '1', null, 'new'), pg_temp.job('108', '1', '1', 'done'),
       pg_temp.job('201', '2', '1', 'done');

-- The helper's answer for each job asked by `person`, in the order given; 'missing' with no helper.
-- `unclosed` asks with the close time taken off the row.
create function pg_temp.sees(person text, jobs_asked text[], unclosed boolean default false) returns text
language plpgsql as $$
declare
  n text;
  answer boolean;
  answers text[] := '{}';
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text, true);
  foreach n in array jobs_asked loop
    execute 'select jobs.sees_customer(
               case when $3 then jsonb_populate_record(j, ''{"closed_at": null}'') else j end, $2)
               from jobs.jobs j where j.id = $1'
      into answer
      using pg_temp.u('e', n), platform.my_business_ids_with('customer.view'), unclosed;
    answers := answers || coalesce(answer::text, 'null');
  end loop;
  return array_to_string(answers, ',');
exception when undefined_function then
  return 'missing';
end $$;

select is(
  pg_temp.sees('2', array['101', '102', '103', '104', '105']) || ',' || pg_temp.sees('2', array['104'], true),
  'true,true,true,false,false,false',
  'Given a tech''s own job that is accepted, on the way or arrived, when `jobs.sees_customer` is asked, then yes; done, canceled, or done with no close time, then no'
);
select is(
  pg_temp.sees('2', array['106', '107']),
  'false,false',
  'Given a job another tech holds, or one nobody holds, when a tech is asked for, then no'
);
select is(
  pg_temp.sees('1', array['101', '104', '105', '107', '108']) || '|' || pg_temp.sees('1', array['201']),
  'true,true,true,true,true|false',
  'Given someone with `customer.view` in the job''s business, then yes for every status; with `customer.view` only in another business, then no'
);
select is(
  (select coalesce(
     (select string_agg(r, ',' order by r) from unnest(array['authenticated', 'jovi_api']) r
       where has_function_privilege(r, p.oid, 'EXECUTE')), 'refused')
     from (select to_regprocedure('jobs.sees_customer(jobs.jobs, uuid[])') as oid) p
    where p.oid is not null),
  'refused',
  'Given jovi_api or authenticated, when they call the helper themselves, then it is refused'
);
select is(
  (select array_agg(n.nspname || '.' || p.proname order by 1)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    -- Any way to write it, in either order: >, >=, between, closed_at + 24 hours, 1 day.
    where p.prosrc ~* 'closed_at[^;]{0,80}''(24 hours?|1 day)'''
       or p.prosrc ~* '''(24 hours?|1 day)''[^;]{0,80}closed_at'),
  array['jobs.save_customer_email'],
  'Given every function of the database, when their text is read, then none compares `closed_at` with 24 hours to show a customer (only `jobs.save_customer_email` keeps that window)'
);

-- Olive: owner of A, tech in B.
select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.u('a', '1'), 'role', 'authenticated')::text, true);
set local role jovi_api;
create temp table listed as
  select jobs.search_jobs(null, null, null, null, null, null, null, null, null, null, null, null, null, 50)
         -> 'items' as items;
reset role;
select is(
  (select format('%s,%s', coalesce(i ->> 'customer_name', 'null'), coalesce(i ->> 'address', 'null'))
     from listed, jsonb_array_elements(items) i where i ->> 'id' = pg_temp.u('e', '201')::text),
  'null,null',
  'Given a person who owns A and is a tech in B, when they list a job they closed for B, then its name and address are null'
);
select is(
  (select format('%s,%s', i ->> 'customer_name', i ->> 'address')
     from listed, jsonb_array_elements(items) i where i ->> 'id' = pg_temp.u('e', '108')::text),
  'Cara 1,108 Main St',
  'and their closed jobs in A show both'
);

select * from finish();
rollback;
