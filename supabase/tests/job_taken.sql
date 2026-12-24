-- B72 acceptance: the office hears when a tech takes a job (F17 "Owner: job taken").
-- Spec: agent-os/specs/2026-12-15-1600-more-notifications
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann and Dan are its techs; Hal is
-- a dispatcher (job.assign); Tom is a lead tech who accepts jobs and also holds job.assign.
-- Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000720a0', '+15550072010', now()),
  ('00000000-0000-0000-0000-0000000720a1', '+15550072011', now()),
  ('00000000-0000-0000-0000-0000000720a3', '+15550072013', now()),
  ('00000000-0000-0000-0000-0000000720a5', '+15550072015', now()),
  ('00000000-0000-0000-0000-0000000720a7', '+15550072017', now()),
  ('00000000-0000-0000-0000-0000000720b0', '+15550072020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000720a0', '+15550072010', 'Olive'),
  ('00000000-0000-0000-0000-0000000720a1', '+15550072011', 'Ann'),
  ('00000000-0000-0000-0000-0000000720a3', '+15550072013', 'Dan'),
  ('00000000-0000-0000-0000-0000000720a5', '+15550072015', 'Hal'),
  ('00000000-0000-0000-0000-0000000720a7', '+15550072017', 'Tom'),
  ('00000000-0000-0000-0000-0000000720b0', '+15550072020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000007200a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000007200b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000720ad', '00000000-0000-0000-0000-00000007200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000720ae', '00000000-0000-0000-0000-00000007200a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000720af', '00000000-0000-0000-0000-00000007200a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000000720ac', '00000000-0000-0000-0000-00000007200a', 'lead', 'Lead tech'),
  ('00000000-0000-0000-0000-0000000720bd', '00000000-0000-0000-0000-00000007200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000007200a'::uuid, '00000000-0000-0000-0000-0000000720ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000007200b', '00000000-0000-0000-0000-0000000720bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720af', k
    from unnest(array['job.assign', 'job.view_all']) k
  union all
  select '00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720ac', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'job.assign']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720a0', '00000000-0000-0000-0000-0000000720ad', true),
  ('00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720a1', '00000000-0000-0000-0000-0000000720ae', true),
  ('00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720a3', '00000000-0000-0000-0000-0000000720ae', true),
  ('00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720a5', '00000000-0000-0000-0000-0000000720af', true),
  ('00000000-0000-0000-0000-00000007200a', '00000000-0000-0000-0000-0000000720a7', '00000000-0000-0000-0000-0000000720ac', true),
  ('00000000-0000-0000-0000-00000007200b', '00000000-0000-0000-0000-0000000720b0', '00000000-0000-0000-0000-0000000720bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000720e1', '00000000-0000-0000-0000-00000007200a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000720f1', '00000000-0000-0000-0000-00000007200a', '+15551112222', 'Carla', '1 Main St', 9);
-- Jobs c1-c8 in Key Pro, all new; only c6 is urgent.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, urgent)
  select ('00000000-0000-0000-0000-0000000720c' || n)::uuid, '00000000-0000-0000-0000-00000007200a',
         '00000000-0000-0000-0000-0000000720f1', '00000000-0000-0000-0000-0000000720e1',
         '1 Main St, Austin', '00000000-0000-0000-0000-0000000720a0', n = 6
    from generate_series(1, 8) n;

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

create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000007200a'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000720a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000720a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000720a3'::uuid $$;
create function pg_temp.hal() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000720a5'::uuid $$;
create function pg_temp.tom() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000720a7'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000720b0'::uuid $$;
create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000720c' || n)::uuid
$$;

-- The caller accepts the job's offer in Key Pro; answers the outcome or 'error <sqlstate>'.
create function pg_temp.accept(person uuid, job uuid) returns text language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  answer := pg_temp.try(format('select dispatch.accept_offer(%L, %L)', pg_temp.key_pro(), job));
  reset role;
  return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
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
create function pg_temp.taken_notices(job uuid, person uuid) returns integer
language sql security definer as $$
  select count(*)::integer from messaging.notifications n
   where n.job_id = job and n.user_id = person and n.category = 'job_taken'
$$;
create function pg_temp.all_taken_notices(job uuid) returns integer language sql security definer as $$
  select count(*)::integer from messaging.notifications n
   where n.job_id = job and n.category = 'job_taken'
$$;
create function pg_temp.taken_pushes(job uuid, person uuid) returns integer
language sql security definer as $$
  select count(*)::integer from platform.outbox o
    join messaging.notifications n on n.id = (o.payload ->> 'notificationId')::uuid
   where o.name = 'NotificationSaved' and n.job_id = job and n.user_id = person
     and n.category = 'job_taken'
$$;

-- Key Pro's wall clock now, to the minute, for a quiet-hours window around it.
create function pg_temp.local_now() returns time language sql as $$
  select date_trunc('minute', now() at time zone 'America/New_York')::time
$$;

-- Olive sends c1 to Ann and Dan, c2 to Tom, c3, c4 and c8 to Ann, c5 and c6 to Dan; she
-- assigns c7 straight to Ann. Ann takes c1 and c8; Tom takes c2.
select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(1), array[pg_temp.ann(), pg_temp.dan()], null);
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(2), array[pg_temp.tom()], null);
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(3), array[pg_temp.ann()], null);
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(4), array[pg_temp.ann()], null);
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(5), array[pg_temp.dan()], null);
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(6), array[pg_temp.dan()], null);
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(8), array[pg_temp.ann()], null);
select dispatch.assign_job(pg_temp.key_pro(), pg_temp.job(7), pg_temp.ann(), true);
reset role;
select pg_temp.accept(pg_temp.ann(), pg_temp.job(1));
select pg_temp.accept(pg_temp.tom(), pg_temp.job(2));
select pg_temp.accept(pg_temp.ann(), pg_temp.job(8));

-- Database

select results_eq(
  $$values (pg_temp.taken_notices(pg_temp.job(1), pg_temp.olive())),
           (pg_temp.taken_notices(pg_temp.job(1), pg_temp.ann())),
           (pg_temp.taken_notices(pg_temp.job(1), pg_temp.dan()))$$,
  $$values (1), (0), (0)$$,
  'Given a job offered to two techs, when one accepts, then the owner gets one `job_taken` notification for that job, and neither tech gets one'
);

select results_eq(
  $$values (pg_temp.taken_notices(pg_temp.job(1), pg_temp.olive())),
           (pg_temp.taken_notices(pg_temp.job(1), pg_temp.hal()))$$,
  $$values (1), (1)$$,
  'Given two people with `job.assign` in the business, when a tech accepts, then each gets one `job_taken` notification'
);

select results_eq(
  $$values (pg_temp.taken_notices(pg_temp.job(2), pg_temp.tom())),
           (pg_temp.taken_notices(pg_temp.job(2), pg_temp.olive()))$$,
  $$values (0), (1)$$,
  'Given a tech who also holds `job.assign`, when they accept an offer, then they get no `job_taken` for their own accept and the owner gets one'
);

select results_eq(
  $$values (pg_temp.accept(pg_temp.ann(), pg_temp.job(1))),
           (pg_temp.taken_notices(pg_temp.job(1), pg_temp.olive())::text),
           (pg_temp.all_taken_notices(pg_temp.job(1))::text)$$,
  $$values ('accepted'), ('1'), ('3')$$,
  'Given an accepted job, when the same tech accepts again, then no second `job_taken` is written'
);

select results_eq(
  $$values (pg_temp.accept(pg_temp.dan(), pg_temp.job(1))),
           (pg_temp.all_taken_notices(pg_temp.job(1))::text)$$,
  $$values ('taken'), ('3')$$,
  'Given an offer another tech already won, when a tech accepts, then the answer is taken and no `job_taken` is written'
);

-- Olive turns job_taken off; Ann takes c3. Olive turns it on; Ann takes c4.
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_setting(pg_temp.key_pro(), 'job_taken', false);
reset role;
create temp table answers (name text primary key, answer text);
insert into answers values ('c3', pg_temp.accept(pg_temp.ann(), pg_temp.job(3)));
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_setting(pg_temp.key_pro(), 'job_taken', true);
reset role;
insert into answers values ('c4', pg_temp.accept(pg_temp.ann(), pg_temp.job(4)));
select results_eq(
  $$values ((select answer from answers where name = 'c3')),
           (pg_temp.taken_notices(pg_temp.job(3), pg_temp.olive())::text),
           (pg_temp.taken_notices(pg_temp.job(3), pg_temp.hal())::text),
           ((select answer from answers where name = 'c4')),
           (pg_temp.taken_notices(pg_temp.job(4), pg_temp.olive())::text)$$,
  $$values ('accepted'), ('0'), ('1'), ('accepted'), ('1')$$,
  'Given an owner who turned `job_taken` off in that business, when a tech accepts, then the accept succeeds and the owner gets no notification; turned on again, the next accept notifies'
);

select is(
  (select jsonb_agg(o.payload - 'notificationId' || jsonb_build_object('matches', (o.payload ->> 'notificationId')::uuid = n.id))
     from platform.outbox o
     join messaging.notifications n on n.id = (o.payload ->> 'notificationId')::uuid
    where o.name = 'NotificationSaved' and n.job_id = pg_temp.job(1) and n.user_id = pg_temp.olive()
      and n.category = 'job_taken'),
  jsonb_build_array(jsonb_build_object('userId', pg_temp.olive(), 'jobId', pg_temp.job(1),
                                       'category', 'job_taken', 'matches', true)),
  'Given a `job_taken` that should push, when it is saved, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction'
);

-- Olive is quiet now; Dan takes c5 (not urgent) and c6 (urgent). Then her quiet hours end.
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), pg_temp.local_now() - interval '90 minutes',
                                 pg_temp.local_now() + interval '450 minutes');
reset role;
select pg_temp.accept(pg_temp.dan(), pg_temp.job(5));
select pg_temp.accept(pg_temp.dan(), pg_temp.job(6));
select pg_temp.as_caller(pg_temp.olive());
select messaging.set_quiet_hours(pg_temp.key_pro(), null, null);
reset role;
select results_eq(
  $$values (pg_temp.taken_notices(pg_temp.job(5), pg_temp.olive())),
           (pg_temp.taken_pushes(pg_temp.job(5), pg_temp.olive())),
           (pg_temp.taken_notices(pg_temp.job(6), pg_temp.olive())),
           (pg_temp.taken_pushes(pg_temp.job(6), pg_temp.olive()))$$,
  $$values (1), (0), (1), (1)$$,
  'Given an owner inside quiet hours and a non-urgent job, when a tech accepts, then the center row is written and no outbox row; for an urgent job, the outbox row is written'
);

-- c7 was assigned straight to Ann; c8 came to her by offer (the control).
select results_eq(
  $$values (pg_temp.all_taken_notices(pg_temp.job(7))),
           (pg_temp.taken_notices(pg_temp.job(8), pg_temp.olive()))$$,
  $$values (0), (1)$$,
  'Given a job the owner assigned straight to a tech, when it is assigned, then no `job_taken` is written'
);

-- Permissions (after the accepts above, before c1 changes hands)

select results_eq(
  $$select n.user_id from messaging.notifications n
     where n.business_id = pg_temp.key_pro() and n.job_id = pg_temp.job(1) and n.category = 'job_taken'
     order by n.user_id$$,
  $$values (pg_temp.olive()), (pg_temp.hal()), (pg_temp.tom())$$,
  'Given owners of business A and B, when a tech of A accepts, then only A''s `job.assign` holders get `job_taken`'
);

select results_eq(
  $$values (pg_temp.seen_by(pg_temp.bob(), 'select count(*)::text from messaging.notifications where category = ''job_taken''')),
           (pg_temp.seen_by(pg_temp.olive(), 'select count(*)::text from messaging.notifications where category = ''job_taken'' and job_id = ''00000000-0000-0000-0000-0000000720c1'''))$$,
  $$values ('0'), ('1')$$,
  'Given owners of business A and B, when a tech of A accepts, then B''s owner reads none in their center'
);

select results_eq(
  $$values (pg_temp.seen_by(pg_temp.dan(), 'select count(*)::text from messaging.notifications where category = ''job_taken''')),
           (pg_temp.seen_by(pg_temp.hal(), 'select count(*)::text from messaging.notifications where category = ''job_taken'' and job_id = ''00000000-0000-0000-0000-0000000720c1'''))$$,
  $$values ('0'), ('1')$$,
  'Given a tech of the business, when they read their center after another tech''s accept, then they have no `job_taken` row'
);

-- Ann hands c1 back; Olive sends it to everyone again; Dan takes it.
select pg_temp.as_caller(pg_temp.ann());
select dispatch.hand_back(pg_temp.key_pro(), pg_temp.job(1), 'Flat tire');
select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job(1), null, null);
reset role;
select results_eq(
  $$values (pg_temp.accept(pg_temp.dan(), pg_temp.job(1))),
           (pg_temp.taken_notices(pg_temp.job(1), pg_temp.olive())::text)$$,
  $$values ('accepted'), ('2')$$,
  'Given a job handed back and accepted by another tech, when they accept, then the owner gets a new `job_taken`'
);

-- Grants

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('messaging.notify_job_taken(uuid,uuid,uuid)') is null
       or has_function_privilege(r, to_regprocedure('messaging.notify_job_taken(uuid,uuid,uuid)'), 'execute')),
  '{}'::text[],
  'Given `messaging.notify_job_taken`, when its grants are checked, then no role can run it'
);

select * from finish();
rollback;
