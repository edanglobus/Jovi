-- B22 acceptance: alert the owner when an offered job is not taken in time.
-- Spec: agent-os/specs/2026-12-14-1830-offer-alert
-- The API runs the sweep as the role jovi_api with no token (a timer is not a person).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures, written as the database owner. Olive owns Key Pro; Hal may assign there too (a
-- dispatcher); Zed was an owner and is disabled; Ann and Dan are techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000044a0', '+15550004410', now()),
  ('00000000-0000-0000-0000-0000000044a1', '+15550004411', now()),
  ('00000000-0000-0000-0000-0000000044a3', '+15550004413', now()),
  ('00000000-0000-0000-0000-0000000044a5', '+15550004415', now()),
  ('00000000-0000-0000-0000-0000000044a6', '+15550004416', now()),
  ('00000000-0000-0000-0000-0000000044b0', '+15550004420', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000044a0', '+15550004410', 'Olive'),
  ('00000000-0000-0000-0000-0000000044a1', '+15550004411', 'Ann'),
  ('00000000-0000-0000-0000-0000000044a3', '+15550004413', 'Dan'),
  ('00000000-0000-0000-0000-0000000044a5', '+15550004415', 'Hal'),
  ('00000000-0000-0000-0000-0000000044a6', '+15550004416', 'Zed'),
  ('00000000-0000-0000-0000-0000000044b0', '+15550004420', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000440a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000440b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000044ad', '00000000-0000-0000-0000-00000000440a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000044ae', '00000000-0000-0000-0000-00000000440a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000044af', '00000000-0000-0000-0000-00000000440a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000000044bd', '00000000-0000-0000-0000-00000000440b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000044be', '00000000-0000-0000-0000-00000000440b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000440a'::uuid, '00000000-0000-0000-0000-0000000044ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000440b', '00000000-0000-0000-0000-0000000044bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000440b', '00000000-0000-0000-0000-0000000044be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044af', k
    from unnest(array['job.assign', 'job.create']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  ('00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044a0', '00000000-0000-0000-0000-0000000044ad', null, true),
  ('00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044a1', '00000000-0000-0000-0000-0000000044ae', 30, true),
  ('00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044a3', '00000000-0000-0000-0000-0000000044ae', null, true),
  ('00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044a5', '00000000-0000-0000-0000-0000000044af', null, true),
  ('00000000-0000-0000-0000-00000000440a', '00000000-0000-0000-0000-0000000044a6', '00000000-0000-0000-0000-0000000044ad', null, false),
  ('00000000-0000-0000-0000-00000000440b', '00000000-0000-0000-0000-0000000044b0', '00000000-0000-0000-0000-0000000044bd', null, true),
  ('00000000-0000-0000-0000-00000000440b', '00000000-0000-0000-0000-0000000044a3', '00000000-0000-0000-0000-0000000044be', null, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000044e1', '00000000-0000-0000-0000-00000000440a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000044e3', '00000000-0000-0000-0000-00000000440b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000044f1', '00000000-0000-0000-0000-00000000440a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000044f3', '00000000-0000-0000-0000-00000000440b', '+15553334444', null, null, 1);
-- Key Pro jobs c1..c8, Bob Locks jobs d1..d4. All start offered.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status)
  select ('00000000-0000-0000-0000-0000000044' || n)::uuid, '00000000-0000-0000-0000-00000000440a',
         '00000000-0000-0000-0000-0000000044f1', '00000000-0000-0000-0000-0000000044e1', '1 Main St',
         '00000000-0000-0000-0000-0000000044a0', 'offered'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status)
  select ('00000000-0000-0000-0000-0000000044' || n)::uuid, '00000000-0000-0000-0000-00000000440b',
         '00000000-0000-0000-0000-0000000044f3', '00000000-0000-0000-0000-0000000044e3', '9 Elm St',
         '00000000-0000-0000-0000-0000000044b0', 'offered'
    from unnest(array['d1', 'd2', 'd3', 'd4']) n;
-- c3 was accepted, c4 canceled, c5 deleted.
update jobs.jobs set status = 'accepted' where id = ('00000000-0000-0000-0000-0000000044' || 'c3')::uuid;
update jobs.jobs set status = 'canceled' where id = ('00000000-0000-0000-0000-0000000044' || 'c4')::uuid;
update jobs.jobs set deleted_at = now() where id = ('00000000-0000-0000-0000-0000000044' || 'c5')::uuid;

grant usage on schema extensions to jovi_api;

create function pg_temp.as_system() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;
create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000044' || n)::uuid
$$;
create function pg_temp.person(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000044' || n)::uuid
$$;
-- An offer sent this many minutes ago; answer null = open.
create function pg_temp.offer(job text, tech text, minutes int, answer text default null)
returns void language plpgsql as $$
begin
  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, sent_at, answer, answered_at)
  select j.business_id, j.id, pg_temp.person(offer.tech), j.created_by,
         now() - make_interval(mins => offer.minutes), offer.answer,
         case when offer.answer is null then null else now() end
    from jobs.jobs j where j.id = pg_temp.job(offer.job);
end
$$;
-- Who got a job_not_taken for a job, as a sorted comma list (reads as the owner of the database).
create function pg_temp.alerted(job text) returns text language sql security definer as $$
  select coalesce(string_agg(u.name, ',' order by u.name), '')
    from messaging.notifications n join identity.users u on u.id = n.user_id
   where n.job_id = pg_temp.job(alerted.job) and n.category = 'job_not_taken'
$$;
create function pg_temp.total() returns bigint language sql security definer as $$
  select count(*) from messaging.notifications where category = 'job_not_taken'
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- c1: late. c2: fresh. c3, c4, c5: not offered any more. c6: declined by all, late.
-- c7: an old offer and a new one (clock restarts). d1: late in another business.
select pg_temp.offer('c1', 'a1', 20);
select pg_temp.offer('c2', 'a1', 2);
select pg_temp.offer('c3', 'a1', 20, 'accepted');
select pg_temp.offer('c4', 'a1', 20, 'taken');
select pg_temp.offer('c5', 'a1', 20);
select pg_temp.offer('c6', 'a1', 20, 'declined');
select pg_temp.offer('c6', 'a3', 20, 'declined');
select pg_temp.offer('c7', 'a1', 20);
select pg_temp.offer('c7', 'a3', 1);
select pg_temp.offer('d1', 'a3', 20);

-- First sweep: c1, c6 and d1 are late.
select pg_temp.as_system();
insert into answers values ('first', messaging.alert_unanswered_offers(10, 100));
select pg_temp.as_owner();

select is(
  pg_temp.alerted('c1'), 'Hal,Olive',
  'Given an offered job whose newest offer is older than the set time, when the sweep runs, then each active member who may assign jobs gets one job_not_taken, and no tech or disabled owner does'
);

select pg_temp.as_system();
insert into answers values ('again', messaging.alert_unanswered_offers(10, 100));
select pg_temp.as_owner();
select is(
  (select jsonb_array_length(answer -> 'notifications')::text from answers where name = 'again')
    || '/' || pg_temp.total()::text,
  '0/5',
  'Given a job already alerted, when the sweep runs again, then nothing new is written'
);

select is(
  pg_temp.alerted('c2') || '|' || pg_temp.alerted('c7'), '|',
  'Given an offered job whose newest offer is newer than the set time, when the sweep runs, then no alert; a new offer to an old job also restarts the clock'
);

select is(
  pg_temp.alerted('c3') || '|' || pg_temp.alerted('c4') || '|' || pg_temp.alerted('c5'), '||',
  'Given a job that was accepted, canceled or deleted, when the sweep runs, then no alert'
);

select is(
  pg_temp.alerted('c6'), 'Hal,Olive',
  'Given a job whose offers were all declined and which is still offered, when the set time passes, then the owner is alerted'
);

-- Hal turns the alert off, then c8 is late.
select pg_temp.offer('c8', 'a1', 20);
insert into messaging.settings (business_id, user_id, category, enabled)
  values ('00000000-0000-0000-0000-00000000440a', pg_temp.person('a5'), 'job_not_taken', false);
select pg_temp.as_system();
select messaging.alert_unanswered_offers(10, 100);
select pg_temp.as_owner();
select is(
  pg_temp.alerted('c8'), 'Olive',
  'Given an owner who turned job_not_taken off, when the sweep runs, then they get none and nobody else is stopped'
);

select is(
  pg_temp.alerted('d1'), 'Bob',
  'Given two businesses with late offered jobs, when the sweep runs, then each owner gets only their own business''s alert'
);

-- Limit: three more late jobs in Bob Locks, one owner each; the sweep takes two rows at a time.
select pg_temp.offer('d2', 'a3', 30);
select pg_temp.offer('d3', 'a3', 30);
select pg_temp.offer('d4', 'a3', 30);
select pg_temp.as_system();
insert into answers values ('limit1', messaging.alert_unanswered_offers(10, 2));
insert into answers values ('limit2', messaging.alert_unanswered_offers(10, 2));
select pg_temp.as_owner();
select is(
  (select jsonb_array_length(answer -> 'notifications')::text from answers where name = 'limit1')
    || '/' || (select jsonb_array_length(answer -> 'notifications')::text from answers where name = 'limit2'),
  '2/1',
  'Given more late jobs than the sweep limit, when it runs, then it handles the limit and the next sweep gets the rest'
);

select is(
  (select string_agg(r, ',' order by r) from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where has_function_privilege(r, 'messaging.alert_unanswered_offers(integer, integer)', 'EXECUTE'))
  || '/' || (select count(*) from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where has_function_privilege(r, 'identity.permission_holder_ids(uuid, text)', 'EXECUTE')),
  'jovi_api/0',
  'Given the new functions, when their grants are checked, then only the API role runs the sweep, and no role runs the helper'
);

select * from finish();
rollback;
