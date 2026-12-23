-- B435 acceptance: the owner's notice of a job a tech added (messaging.plan_job_added, tell_job_added).
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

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

-- The queue worker runs the job's notice item, with no caller.
create function pg_temp.tell(n text) returns text language sql as $$
  select coalesce(a ->> 'outcome', a ->> 'sqlstate')
    from pg_temp.api(null, format('select messaging.tell_job_added(%L, %L)',
                                  pg_temp.u('b', '1'), pg_temp.u('e', n))) a
$$;
-- Who has the job's notice, by name.
create function pg_temp.told(n text) returns text language sql as $$
  select coalesce(string_agg(u.name, ',' order by u.name), 'nobody')
    from messaging.notifications x join identity.users u on u.id = x.user_id
   where x.job_id = pg_temp.u('e', n) and x.category = 'job_added'
$$;
-- How many pushes of the job wait in the outbox.
create function pg_temp.pushes(n text) returns integer language sql as $$
  select count(*)::int from platform.outbox o
   where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.u('e', n)::text
$$;

-- What the reader's center shows on the job's row; 'none' with no row.
create function pg_temp.added_job(person text, n text) returns jsonb language sql as $$
  select coalesce(
    (select x -> 'added_job' from jsonb_array_elements(
       pg_temp.api(person, 'select messaging.notifications_page(null, null, null, 100)') -> 'notifications') x
      where x ->> 'job_id' = pg_temp.u('e', n)::text and x ->> 'category' = 'job_added'), '"none"')
$$;

select pg_temp.customer('1', '+15554359301', 'Sally', 'sally@example.com', '9 Saved Rd');
select pg_temp.sent('300', '1', '3');
create temp table adds as
  select pg_temp.add('2', '301', '+15554359301', 'Tom', 'tom@example.com') as a,
         pg_temp.add('2', '302', '+15554359302', scheduled => now() + interval '2 hours') as b,
         pg_temp.add('2', '303', '+15554359303') as c,
         pg_temp.add('1', '304', '+15554359304') as d;

select ok(messaging.is_category('job_added'), 'Given `messaging.is_category`, when it reads `job_added`, then it is a category');
select results_eq(
  $$select q.payload, q.run_at - j.created_at, q.state, to_jsonb(q) -> 'requested_by',
           pg_temp.told('301')
      from platform.queue q join jobs.jobs j on j.id = pg_temp.u('e', '301')
     where q.kind = 'messaging.job_added' and q.payload ->> 'jobId' = pg_temp.u('e', '301')::text$$,
  $$select jsonb_build_object('jobId', pg_temp.u('e', '301')), interval '20 seconds', 'waiting', 'null'::jsonb, 'nobody'$$,
  'Given less than 20 seconds, then there is no notice yet: one queue item with the job id only is planned for 20 seconds after the save'
);

select pg_temp.age('301', 20), pg_temp.age('302', 20), pg_temp.age('304', 20);
select results_eq(
  $$select pg_temp.tell('301'), pg_temp.told('301'), pg_temp.tell('304'), pg_temp.told('304'),
           pg_temp.pushes('301')$$,
  $$values ('ok', 'Mia,Olive', 'ok', 'Mia', 2)$$,
  'Given a job was added 20 seconds ago, then each person with `job.view_all` gets one `job_added` notice and push; the adder gets none, an owner who adds too'
);
select results_eq(
  $$select pg_temp.tell('302'), pg_temp.added_job('1', '301') -> 'customer_has_open_job',
           pg_temp.added_job('1', '302') -> 'customer_has_open_job'$$,
  $$values ('ok', 'true'::jsonb, 'false'::jsonb)$$,
  'Given another tech holds an open job for that phone, then the notice says the customer already has an open job; with none it says false'
);
select results_eq(
  $$select a ->> 'tech_name', (a ->> 'starts_at')::timestamptz = now() + interval '2 hours',
           (pg_temp.added_job('1', '301') ->> 'starts_at')::timestamptz = now() - interval '20 seconds',
           (select array_agg(k order by k) from jsonb_object_keys(case jsonb_typeof(a) when 'object' then a else '{}' end) k)
      from pg_temp.added_job('1', '302') a$$,
  $$values ('Ann', true, true, array['customer_has_open_job', 'starts_at', 'tech_name'])$$,
  'Given the notice, then it has the tech''s name and the start (a now job: when it was added), and nothing of the customer'
);
select results_eq(
  $$select pg_temp.tell('301'), pg_temp.told('301'),
           pg_temp.pushes('301')$$,
  $$values ('ok', 'Mia,Olive', 2)$$,
  'Given the queue runs the item twice, then there is one notice per person and no second push'
);
create temp table undone as select pg_temp.undo('2', '303') as outcome;
select results_eq(
  $$select (select outcome from undone), pg_temp.tell('303'), pg_temp.told('303')$$,
  $$values ('undone', 'skipped', 'nobody')$$,
  'Given an undone job, when its item runs, then it is skipped and nobody gets a notice'
);
create temp table switched as
  select pg_temp.api('1', format('select messaging.set_setting(%L, %L, false)', pg_temp.u('b', '1'), 'job_added')) as off,
         pg_temp.add('2', '305', '+15554359305') as added;
select pg_temp.age('305', 20);
select results_eq(
  $$select (select off ->> 'outcome' from switched), pg_temp.tell('305'), pg_temp.told('305')$$,
  $$values ('ok', 'ok', 'Mia')$$,
  'Given an owner turned the `job_added` switch off, then no notice; it is on by default'
);
-- Mia's role loses job.view_all.
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.u('f', '13') and permission_key = 'job.view_all';
select results_eq(
  $$select pg_temp.added_job('4', '301'), jsonb_typeof(pg_temp.added_job('1', '301'))$$,
  $$values ('null'::jsonb, 'object')$$,
  'Given a person who can''t see all jobs any more reads an old notice, then `addedJob` is null'
);

select * from finish();
rollback;
