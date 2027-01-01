-- B218 acceptance: the office hears when a job is closed; the amount only with money rights.
-- Spec: agent-os/specs/2026-12-18-1600-job-closed-notice
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann and Dan are its techs; Hal
-- is a dispatcher (sees all jobs, no money); Pia is a partner (sees all jobs and money).
-- Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002180a0', '+15550218010', now()),
  ('00000000-0000-0000-0000-0000002180a1', '+15550218011', now()),
  ('00000000-0000-0000-0000-0000002180a3', '+15550218013', now()),
  ('00000000-0000-0000-0000-0000002180a5', '+15550218015', now()),
  ('00000000-0000-0000-0000-0000002180a7', '+15550218017', now()),
  ('00000000-0000-0000-0000-0000002180b0', '+15550218020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002180a0', '+15550218010', 'Olive'),
  ('00000000-0000-0000-0000-0000002180a1', '+15550218011', 'Ann'),
  ('00000000-0000-0000-0000-0000002180a3', '+15550218013', 'Dan'),
  ('00000000-0000-0000-0000-0000002180a5', '+15550218015', 'Hal'),
  ('00000000-0000-0000-0000-0000002180a7', '+15550218017', 'Pia'),
  ('00000000-0000-0000-0000-0000002180b0', '+15550218020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000021800a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000021800b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002180ad', '00000000-0000-0000-0000-00000021800a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002180ae', '00000000-0000-0000-0000-00000021800a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002180af', '00000000-0000-0000-0000-00000021800a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000002180ac', '00000000-0000-0000-0000-00000021800a', 'partner', 'Partner'),
  ('00000000-0000-0000-0000-0000002180bd', '00000000-0000-0000-0000-00000021800b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000021800a'::uuid, '00000000-0000-0000-0000-0000002180ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000021800b', '00000000-0000-0000-0000-0000002180bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180af', k
    from unnest(array['job.create', 'job.assign', 'job.view_all', 'job.cancel']) k
  union all
  select '00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180ac', k
    from unnest(array['job.view_all', 'balance.view_all']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180a0', '00000000-0000-0000-0000-0000002180ad', true),
  ('00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180a1', '00000000-0000-0000-0000-0000002180ae', true),
  ('00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180a3', '00000000-0000-0000-0000-0000002180ae', true),
  ('00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180a5', '00000000-0000-0000-0000-0000002180af', true),
  ('00000000-0000-0000-0000-00000021800a', '00000000-0000-0000-0000-0000002180a7', '00000000-0000-0000-0000-0000002180ac', true),
  ('00000000-0000-0000-0000-00000021800b', '00000000-0000-0000-0000-0000002180b0', '00000000-0000-0000-0000-0000002180bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000002180e1', '00000000-0000-0000-0000-00000021800a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000002180f1', '00000000-0000-0000-0000-00000021800a', '+15551112222', 'Carla', '1 Main St', 9);
-- Jobs c1-c7 in Key Pro, none urgent.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000002180c' || n)::uuid, '00000000-0000-0000-0000-00000021800a',
         '00000000-0000-0000-0000-0000002180f1', '00000000-0000-0000-0000-0000002180e1',
         '1 Main St, Austin', '00000000-0000-0000-0000-0000002180a0'
    from generate_series(1, 7) n;

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Runs a call that answers jsonb; a failure answers {error: sqlstate} and rolls back only itself.
create function pg_temp.try(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return coalesce(answer, 'null'::jsonb);
exception when others then
  return jsonb_build_object('error', sqlstate, 'message', sqlerrm);
end
$$;

create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000021800a'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002180a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002180a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002180a3'::uuid $$;
create function pg_temp.hal() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002180a5'::uuid $$;
create function pg_temp.pia() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002180a7'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002180b0'::uuid $$;
create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002180c' || n)::uuid
$$;
create function pg_temp.number_of(n int) returns integer language sql as $$
  select j.number from jobs.jobs j where j.id = pg_temp.job(n)
$$;

-- The database owner walks a job along legal moves.
create function pg_temp.walk(n int, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.job(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.job(n);
  end loop;
end
$$;

-- Money as the API sends it: $200, no parts, the tech at 40% paid in cash.
create function pg_temp.money() returns jsonb language sql as $$
  select jsonb_build_object('amount_cents', 20000, 'parts', '[]'::jsonb, 'payment_method', 'cash',
                            'paid_to', 'tech', 'tech_percent', 40, 'tech_share_cents', 8000,
                            'business_share_cents', 12000, 'balance_change_cents', -12000)
$$;

-- The caller closes a Key Pro job done (or customer canceled); answers the outcome or 'error <sqlstate>'.
create function pg_temp.close(person uuid, n int, result text default 'done') returns text
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  if result = 'done' then
    answer := pg_temp.try(format('select jobs.close_job(%L, %L, ''done'', %L::jsonb, null)',
                                 pg_temp.key_pro(), pg_temp.job(n), pg_temp.money()));
  else
    answer := pg_temp.try(format('select jobs.close_job(%L, %L, ''customer_canceled'', null, ''No one home'')',
                                 pg_temp.key_pro(), pg_temp.job(n)));
  end if;
  reset role;
  return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
end
$$;

-- The person's center row for a job and category, as the API reads the page.
create function pg_temp.center_row(person uuid, n int, category text default 'job_closed') returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  answer := pg_temp.try('select messaging.notifications_page(null, null, null, 100)');
  reset role;
  return (select r from jsonb_array_elements(answer -> 'notifications') r
           where r ->> 'job_id' = pg_temp.job(n)::text and r ->> 'category' = center_row.category);
end
$$;

-- Reads as a signed-in user (RLS applies), then goes back to the owner.
create function pg_temp.seen_by(person uuid, statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute statement into answer;
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  reset role;
  return answer;
end
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.closed_notices(n int, person uuid) returns integer
language sql security definer as $$
  select count(*)::integer from messaging.notifications x
   where x.job_id = pg_temp.job(n) and x.user_id = person and x.category = 'job_closed'
$$;
create function pg_temp.all_closed_notices(n int) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications x
   where x.job_id = pg_temp.job(n) and x.category = 'job_closed'
$$;
create function pg_temp.closed_pushes(n int, person uuid) returns integer
language sql security definer as $$
  select count(*)::integer from platform.outbox o
    join messaging.notifications x on x.id = (o.payload ->> 'notificationId')::uuid
   where o.name = 'NotificationSaved' and x.job_id = pg_temp.job(n) and x.user_id = person
     and x.category = 'job_closed'
$$;

-- Key Pro's wall clock now, to the minute, for a quiet-hours window around it.
create function pg_temp.local_now() returns time language sql as $$
  select date_trunc('minute', now() at time zone 'America/New_York')::time
$$;

-- Ann holds c1, c2, c3, c5 and c7 (arrived) and c4 (on the way); Dan holds c6 (arrived).
select pg_temp.walk(n, pg_temp.ann(), array['accepted', 'on_the_way', 'arrived']) from unnest(array[1, 2, 3, 5, 7]) n;
select pg_temp.walk(4, pg_temp.ann(), array['accepted', 'on_the_way']);
select pg_temp.walk(6, pg_temp.dan(), array['accepted', 'on_the_way', 'arrived']);

create temp table answers (name text primary key, answer text);
grant all on answers to jovi_api;
insert into answers values ('c1', pg_temp.close(pg_temp.ann(), 1));
insert into answers values ('c2', pg_temp.close(pg_temp.olive(), 2));
insert into answers values ('c3', pg_temp.close(pg_temp.ann(), 3, 'customer_canceled'));
insert into answers values ('c4', pg_temp.close(pg_temp.ann(), 4));

-- Database

select results_eq(
  $$values ((select answer from answers where name = 'c1')),
           (pg_temp.closed_notices(1, pg_temp.olive())::text), (pg_temp.closed_notices(1, pg_temp.hal())::text),
           (pg_temp.closed_notices(1, pg_temp.pia())::text), (pg_temp.closed_notices(1, pg_temp.ann())::text),
           (pg_temp.closed_notices(1, pg_temp.dan())::text)$$,
  $$values ('closed'), ('1'), ('1'), ('1'), ('0'), ('0')$$,
  'Given a tech who closes their job done, when the close answers closed, then each `job.view_all` holder of the business gets one `job_closed` for that job, and the tech gets none'
);

select results_eq(
  $$values ((select answer from answers where name = 'c2')),
           (pg_temp.closed_notices(2, pg_temp.olive())::text), (pg_temp.closed_notices(2, pg_temp.hal())::text)$$,
  $$values ('closed'), ('0'), ('1')$$,
  'Given an owner who closes a job done themselves, when it closes, then the owner gets no `job_closed` and the other `job.view_all` holder gets one'
);

select results_eq(
  $$values ((select answer from answers where name = 'c3')), (pg_temp.all_closed_notices(3)::text)$$,
  $$values ('closed'), ('0')$$,
  'Given a job closed as customer canceled, when it closes, then no `job_closed` is written'
);

select results_eq(
  $$values ((select answer from answers where name = 'c4')), (pg_temp.all_closed_notices(4)::text)$$,
  $$values ('illegal'), ('0')$$,
  'Given a close refused as illegal, when it answers, then no `job_closed` is written'
);

-- Olive turns job_closed off; Ann closes c5. Olive turns it on again.
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_setting(pg_temp.key_pro(), 'job_closed', false);
reset role;
insert into answers values ('c5', pg_temp.close(pg_temp.ann(), 5));
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_setting(pg_temp.key_pro(), 'job_closed', true);
reset role;
select results_eq(
  $$values ((select answer from answers where name = 'c5')),
           (pg_temp.closed_notices(5, pg_temp.olive())::text), (pg_temp.closed_notices(5, pg_temp.hal())::text)$$,
  $$values ('closed'), ('0'), ('1')$$,
  'Given an owner who turned `job_closed` off in that business, when a tech closes a job done, then the close succeeds and the owner gets no notification'
);

select is(
  (select jsonb_agg(o.payload - 'notificationId' || jsonb_build_object('matches', (o.payload ->> 'notificationId')::uuid = x.id))
     from platform.outbox o
     join messaging.notifications x on x.id = (o.payload ->> 'notificationId')::uuid
    where o.name = 'NotificationSaved' and x.job_id = pg_temp.job(1) and x.user_id = pg_temp.olive()
      and x.category = 'job_closed'),
  jsonb_build_array(jsonb_build_object('userId', pg_temp.olive(), 'jobId', pg_temp.job(1),
                                       'category', 'job_closed', 'matches', true)),
  'Given a `job_closed` that should push, when it is saved, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction'
);

-- Olive is quiet now; Dan closes c6 (not urgent). Then her quiet hours end.
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.local_now() - interval '90 minutes',
                                 pg_temp.local_now() + interval '450 minutes');
reset role;
insert into answers values ('c6', pg_temp.close(pg_temp.dan(), 6));
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), null, null);
reset role;
select results_eq(
  $$values ((select answer from answers where name = 'c6')),
           (pg_temp.closed_notices(6, pg_temp.olive())::text), (pg_temp.closed_pushes(6, pg_temp.olive())::text),
           (pg_temp.closed_pushes(6, pg_temp.hal())::text)$$,
  $$values ('closed'), ('1'), ('0'), ('1')$$,
  'Given an owner inside quiet hours and a non-urgent job, when it closes, then the center row is written and no outbox row'
);

select is(
  pg_temp.center_row(pg_temp.olive(), 1) - array['id', 'business_id', 'user_id', 'created_at', 'read_at', 'business_name', 'job_title', 'job', 'job_id', 'category'],
  jsonb_build_object('job_number', pg_temp.number_of(1), 'amount_cents', 20000, 'tax_cents', 0, 'job_change', null),
  'Given an owner with money rights, when they read their center, then the `job_closed` row has the job''s number and its amount in cents'
);

select is(
  pg_temp.center_row(pg_temp.hal(), 1) - array['id', 'business_id', 'user_id', 'created_at', 'read_at', 'business_name', 'job_title', 'job', 'job_id', 'category'],
  jsonb_build_object('job_number', pg_temp.number_of(1), 'amount_cents', null, 'tax_cents', null, 'job_change', null),
  'Given a person who sees all jobs but has no money rights, when they read their center, then the `job_closed` row has the job''s number and no amount'
);

-- As a correction would (jobs.correct_amount's mark; the test runs as that function's owner).
select platform.open_mark('jobs.correcting', pg_temp.job(1));
update jobs.jobs set amount_cents = 25000, tech_share_cents = 10000, business_share_cents = 15000
 where id = pg_temp.job(1);
select platform.close_mark('jobs.correcting');
select is(
  (pg_temp.center_row(pg_temp.olive(), 1) ->> 'amount_cents')::bigint,
  25000::bigint,
  'Given the job''s amount changed after the close, when the owner reads the center, then the row shows the new amount'
);

update jobs.jobs set deleted_at = now() where id = pg_temp.job(2);
select is(
  pg_temp.center_row(pg_temp.pia(), 2) - array['id', 'business_id', 'user_id', 'created_at', 'read_at', 'business_name', 'job_title', 'job', 'job_id', 'category'],
  jsonb_build_object('job_number', null, 'amount_cents', null, 'tax_cents', null, 'job_change', null),
  'Given a deleted job, when a person with money rights reads the center, then its `job_closed` row has no number and no amount'
);

-- A job_changed row for Olive on c7, written by the owner like a sender would.
insert into messaging.notifications (business_id, user_id, category, job_id)
  values (pg_temp.key_pro(), pg_temp.olive(), 'job_changed', pg_temp.job(7));
select is(
  pg_temp.center_row(pg_temp.olive(), 7, 'job_changed') - array['id', 'business_id', 'user_id', 'created_at', 'read_at', 'business_name', 'job_title', 'job', 'job_id', 'category'],
  jsonb_build_object('job_number', null, 'amount_cents', null, 'tax_cents', null, 'job_change', null),
  'Given a row of another category, when the center is read, then it has no number and no amount'
);

-- Grants

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('messaging.notify_job_closed(uuid,uuid,uuid)') is null
       or has_function_privilege(r, to_regprocedure('messaging.notify_job_closed(uuid,uuid,uuid)'), 'execute')),
  '{}'::text[],
  'Given `messaging.notify_job_closed`, when its grants are checked, then no role can run it'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('jobs.closed_notice_seen_by_caller(uuid,uuid)') is null
       or has_function_privilege(r, to_regprocedure('jobs.closed_notice_seen_by_caller(uuid,uuid)'), 'execute')),
  '{}'::text[],
  'Given `jobs.closed_notice_seen_by_caller`, when its grants are checked, then no role can run it'
);

-- Permissions

select results_eq(
  $$select x.user_id from messaging.notifications x
     where x.job_id = pg_temp.job(1) and x.category = 'job_closed' order by x.user_id$$,
  $$values (pg_temp.olive()), (pg_temp.hal()), (pg_temp.pia())$$,
  'Given owners of business A and B, when a tech of A closes a job done, then only A''s `job.view_all` holders get `job_closed`'
);

select results_eq(
  $$values (pg_temp.seen_by(pg_temp.bob(), 'select count(*)::text from messaging.notifications where category = ''job_closed''')),
           ((pg_temp.center_row(pg_temp.bob(), 1)) is null::text)$$,
  $$values ('0'), ('true')$$,
  'Given owners of business A and B, when a tech of A closes a job done, then B''s owner reads none in their center'
);

select results_eq(
  $$values (pg_temp.seen_by(pg_temp.ann(), 'select count(*)::text from messaging.notifications where category = ''job_closed''')),
           ((pg_temp.center_row(pg_temp.ann(), 1)) is null::text)$$,
  $$values ('0'), ('true')$$,
  'Given a tech of the business, when they read their center after a close, then they have no `job_closed` row'
);

insert into answers values ('pia_before', pg_temp.center_row(pg_temp.pia(), 1) ->> 'amount_cents');
update identity.role_permissions set deleted_at = now()
 where role_id = '00000000-0000-0000-0000-0000002180ac' and permission_key = 'balance.view_all';
select results_eq(
  $$values ((select answer from answers where name = 'pia_before')),
           (((pg_temp.center_row(pg_temp.pia(), 1) ->> 'job_number')::integer = pg_temp.number_of(1))::text),
           (pg_temp.center_row(pg_temp.pia(), 1) ->> 'amount_cents')$$,
  $$values ('25000'), ('true'), (null::text)$$,
  'Given a person whose money right was taken away after the close, when they read the center, then the row has no amount'
);

select * from finish();
rollback;
