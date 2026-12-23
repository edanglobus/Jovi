-- B501 acceptance (d): dispatch.send_offers with `only` sends to free techs and skips the rest.
-- Spec: agent-os/specs/2026-12-23-1120-offers-free-techs-only
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000501' || lpad(s, 6, '0'))::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('a0') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('a1') $$;
create function pg_temp.mike() returns uuid language sql immutable as $$ select pg_temp.id('a2') $$;
create function pg_temp.carlos() returns uuid language sql immutable as $$ select pg_temp.id('a3') $$;
-- Turned off member of Key Pro; a dispatcher holds job.assign but not job.view_all.
create function pg_temp.gone() returns uuid language sql immutable as $$ select pg_temp.id('a4') $$;
create function pg_temp.pat() returns uuid language sql immutable as $$ select pg_temp.id('a5') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('b0') $$;
create function pg_temp.tom() returns uuid language sql immutable as $$ select pg_temp.id('b1') $$;
create function pg_temp.nobody() returns uuid language sql immutable as $$ select pg_temp.id('ff') $$;
create function pg_temp.job(n integer) returns uuid language sql immutable as $$ select pg_temp.id('c' || n) $$;

-- Fixtures, written as the database owner.
insert into auth.users (id, phone, phone_confirmed_at)
  select p.id, p.phone, now() from (values
    (pg_temp.olive(), '+15555010010'), (pg_temp.dani(), '+15555010011'), (pg_temp.mike(), '+15555010012'),
    (pg_temp.carlos(), '+15555010013'), (pg_temp.gone(), '+15555010014'), (pg_temp.pat(), '+15555010015'),
    (pg_temp.bob(), '+15555010020'), (pg_temp.tom(), '+15555010021')) p (id, phone);
insert into identity.users (id, phone, name)
  select u.id, case when u.phone like '+%' then u.phone else '+' || u.phone end, 'Person' from auth.users u where u.phone ~ '^\+?1555501';
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('af'), pg_temp.key_pro(), 'dispatcher', 'Dispatcher'),
  (pg_temp.id('bd'), pg_temp.bob_locks(), 'owner', 'Owner'),
  (pg_temp.id('be'), pg_temp.bob_locks(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.key_pro(), pg_temp.id('af'), 'job.assign'
  union all
  select pg_temp.bob_locks(), pg_temp.id('be'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('ad'), true),
  (pg_temp.key_pro(), pg_temp.dani(), pg_temp.id('ae'), true),
  (pg_temp.key_pro(), pg_temp.mike(), pg_temp.id('ae'), true),
  (pg_temp.key_pro(), pg_temp.carlos(), pg_temp.id('ae'), true),
  (pg_temp.key_pro(), pg_temp.gone(), pg_temp.id('ae'), false),
  (pg_temp.key_pro(), pg_temp.pat(), pg_temp.id('af'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('bd'), true),
  (pg_temp.bob_locks(), pg_temp.tom(), pg_temp.id('be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.key_pro(), 'lockout', 'Lockout', 'car', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f1'), pg_temp.key_pro(), '+15555013333', 'Carla', '1 Main St', 3);

-- One new job per test, each on its own day at 10:00, so one test's busy tech is free in the others.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at,
                       duration_minutes)
  select pg_temp.job(n), pg_temp.key_pro(), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St', pg_temp.olive(),
         timestamptz '2027-01-01 10:00+00' + make_interval(days => n), 60
    from generate_series(1, 17) n;
-- A taken job of a tech, `at_minutes` from the start of job n.
create function pg_temp.busy(n integer, tech uuid, at_minutes integer) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id,
                         accepted_at, scheduled_at, duration_minutes)
  select gen_random_uuid(), j.business_id, j.customer_id, j.job_type_id, j.address, j.created_by, 'accepted', tech, now(),
         j.scheduled_at + make_interval(mins => at_minutes), 60
    from jobs.jobs j where j.id = pg_temp.job(n)
$$;
select pg_temp.busy(1, pg_temp.mike(), 30);
select pg_temp.busy(2, pg_temp.mike(), 30);
select pg_temp.busy(3, pg_temp.mike(), -60);
select pg_temp.busy(4, pg_temp.mike(), 30);
select pg_temp.busy(12, pg_temp.dani(), 0);
select pg_temp.busy(12, pg_temp.mike(), 0);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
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
  return jsonb_build_object('error', sqlstate);
end
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;
-- The 4-argument call, kept by name.
create function pg_temp.send(name text, job integer, techs uuid[], only_who text) returns void language sql as $$
  insert into answers values (name, pg_temp.try(format('select dispatch.send_offers(%L, %L, %L::uuid[], %L::text)',
    pg_temp.key_pro(), pg_temp.job(job), techs, only_who)))
$$;
create function pg_temp.send3(name text, job integer, techs uuid[]) returns void language sql as $$
  insert into answers values (name, pg_temp.try(format('select dispatch.send_offers(%L, %L, %L::uuid[])',
    pg_temp.key_pro(), pg_temp.job(job), techs)))
$$;
create function pg_temp.answer(name text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = answer.name
$$;
create function pg_temp.asked(name text) returns jsonb language sql as $$
  select pg_temp.answer(name) -> 'asked_tech_ids'
$$;
create function pg_temp.skipped(name text) returns jsonb language sql as $$
  select pg_temp.answer(name) -> 'skipped'
$$;
create function pg_temp.ids(variadic techs uuid[]) returns jsonb language sql as $$ select to_jsonb(techs) $$;
create function pg_temp.skip(tech uuid, reason text) returns jsonb language sql as $$
  select jsonb_build_object('tech_id', tech, 'reason', reason)
$$;
-- Who holds which offer of a job, as "tech answer" in tech order.
create function pg_temp.offers(job integer) returns text[] language sql security definer as $$
  select coalesce(array_agg(right(o.tech_id::text, 2) || ' ' || coalesce(o.answer, 'open') order by o.tech_id), '{}')
    from dispatch.job_offers o where o.job_id = pg_temp.job(offers.job)
$$;
create function pg_temp.sent_at(job integer, tech uuid) returns timestamptz language sql security definer as $$
  select o.sent_at from dispatch.job_offers o where o.job_id = pg_temp.job(sent_at.job) and o.tech_id = tech
$$;
create function pg_temp.pushes(job integer, tech uuid) returns bigint language sql security definer as $$
  select count(*) from messaging.notifications n
   where n.job_id = pg_temp.job(pushes.job) and n.user_id = tech and n.category = 'job_offer'
$$;
create function pg_temp.notify(job integer) returns jsonb language sql as $$
  select pg_temp.try(format('select messaging.notify_offers(%L, %L)', pg_temp.key_pro(), pg_temp.job(job)))
$$;
create function pg_temp.set_off(tech uuid) returns void language sql security definer as $$
  insert into dispatch.availability (business_id, tech_id, available) values (pg_temp.key_pro(), tech, false)
$$;
create function pg_temp.set_all_on() returns void language sql security definer as $$
  delete from dispatch.availability where business_id = pg_temp.key_pro()
$$;
create temp table kept (name text primary key, value text);
grant all on kept to public;

-- Act, as Olive. Busy techs first.
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.send('free_all', 1, null, 'free');
select pg_temp.send('free_listed', 2, array[pg_temp.dani(), pg_temp.mike(), pg_temp.carlos()], 'free');
select pg_temp.send('back_to_back', 3, array[pg_temp.mike()], 'free');
select pg_temp.send('taking_busy', 4, array[pg_temp.mike()], 'taking_offers');
select pg_temp.send('no_list', 5, null, 'taking_offers');

-- Skips.
select pg_temp.set_off(pg_temp.carlos());
select pg_temp.send('unavailable', 6, array[pg_temp.dani(), pg_temp.carlos()], 'taking_offers');
select pg_temp.set_all_on();
select pg_temp.send('not_a_tech', 7,
  array[pg_temp.dani(), pg_temp.nobody(), pg_temp.gone(), pg_temp.tom()], 'taking_offers');

select pg_temp.send3('before_decline', 8, array[pg_temp.dani()]);
select pg_temp.as_owner();
update dispatch.job_offers set answer = 'declined', answered_at = now(), sent_at = sent_at - interval '12 minutes'
 where job_id = pg_temp.job(8);
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.send('declined', 8, array[pg_temp.dani(), pg_temp.mike()], 'taking_offers');

select pg_temp.send3('first_fresh', 9, array[pg_temp.dani()]);
select pg_temp.notify(9);
insert into kept values ('sent_at', pg_temp.sent_at(9, pg_temp.dani())::text),
                        ('pushes', pg_temp.pushes(9, pg_temp.dani())::text);
select pg_temp.send('fresh', 9, array[pg_temp.dani()], 'taking_offers');
select pg_temp.notify(9);

select pg_temp.set_off(pg_temp.carlos());
select pg_temp.send('twice', 10,
  array[pg_temp.dani(), pg_temp.carlos(), pg_temp.dani(), pg_temp.carlos()], 'taking_offers');
select pg_temp.set_all_on();

select pg_temp.send3('first_earlier', 11, array[pg_temp.dani()]);
select pg_temp.send('later', 11, array[pg_temp.mike()], 'taking_offers');

select pg_temp.send('all_skipped', 12, array[pg_temp.dani(), pg_temp.mike()], 'free');

-- Old callers.
select pg_temp.set_off(pg_temp.carlos());
select pg_temp.send('old_refused', 13, array[pg_temp.dani(), pg_temp.carlos()], null);
select pg_temp.set_all_on();
select pg_temp.as_owner();
select pg_temp.busy(14, pg_temp.mike(), 0);
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.send('old_all', 14, null, null);
select pg_temp.send3('three_args', 15, array[pg_temp.dani()]);

-- Permissions.
select pg_temp.as_caller(pg_temp.dani());
select pg_temp.send('no_assign', 16, array[pg_temp.mike()], 'free');
select pg_temp.as_caller(pg_temp.pat());
select pg_temp.set_off(pg_temp.carlos());
select pg_temp.send('dispatcher_all', 16, null, 'taking_offers');
select pg_temp.send('dispatcher_listed', 17, array[pg_temp.dani(), pg_temp.carlos()], 'taking_offers');
select pg_temp.set_all_on();
select pg_temp.as_owner();

-- Only free techs
select is(
  jsonb_build_array(pg_temp.asked('free_all'),
    pg_temp.skipped('free_all'),
    to_jsonb(pg_temp.offers(1))),
  jsonb_build_array(pg_temp.ids(pg_temp.dani(), pg_temp.carlos()),
    jsonb_build_array(pg_temp.skip(pg_temp.mike(), 'busy')),
    to_jsonb(array['a1 open', 'a3 open']::text[])),
  'Given `only: free` and no list, when the job is sent, then every other tech who takes offers and has no job at that time gets an offer, and the busy ones are in `skipped` as `busy`'
);

select is(
  jsonb_build_array(pg_temp.asked('free_listed'),
    pg_temp.skipped('free_listed'),
    to_jsonb(pg_temp.offers(2))),
  jsonb_build_array(pg_temp.ids(pg_temp.dani(), pg_temp.carlos()),
    jsonb_build_array(pg_temp.skip(pg_temp.mike(), 'busy')),
    to_jsonb(array['a1 open', 'a3 open']::text[])),
  'Given `only: free` and a listed tech with a job at that time, then that tech is skipped as `busy` and the others are asked'
);

select is(
  jsonb_build_array(pg_temp.asked('back_to_back'),
    pg_temp.skipped('back_to_back')),
  jsonb_build_array(pg_temp.ids(pg_temp.mike()),
    '[]'::jsonb),
  'Given a tech whose other job ends when this one starts, then they are free'
);

select is(
  jsonb_build_array(pg_temp.asked('taking_busy'),
    pg_temp.skipped('taking_busy'),
    to_jsonb(pg_temp.offers(4))),
  jsonb_build_array(pg_temp.ids(pg_temp.mike()),
    '[]'::jsonb,
    to_jsonb(array['a2 open']::text[])),
  'Given `only: taking_offers` and a listed busy tech, then they get the offer'
);

select is(
  jsonb_build_array(pg_temp.asked('no_list'),
    pg_temp.skipped('no_list'),
    to_jsonb(pg_temp.offers(5))),
  jsonb_build_array(pg_temp.ids(pg_temp.dani(), pg_temp.mike(), pg_temp.carlos()),
    '[]'::jsonb,
    to_jsonb(array['a1 open', 'a2 open', 'a3 open']::text[])),
  'Given `only` and no list, then the caller gets no offer and is not in `skipped`'
);

-- Skipped, not refused

select is(
  jsonb_build_array(pg_temp.asked('unavailable'),
    pg_temp.skipped('unavailable'),
    to_jsonb(pg_temp.offers(6))),
  jsonb_build_array(pg_temp.ids(pg_temp.dani()),
    jsonb_build_array(pg_temp.skip(pg_temp.carlos(), 'unavailable')),
    to_jsonb(array['a1 open']::text[])),
  'Given `only` and a list with a tech who takes no offers, then the others get the offer and that tech is in `skipped` as `unavailable`'
);

select is(
  jsonb_build_array(pg_temp.asked('not_a_tech'),
    pg_temp.skipped('not_a_tech')),
  jsonb_build_array(pg_temp.ids(pg_temp.dani()),
    jsonb_build_array(pg_temp.skip(pg_temp.gone(), 'not_a_tech'), pg_temp.skip(pg_temp.tom(), 'not_a_tech'), pg_temp.skip(pg_temp.nobody(), 'not_a_tech'))),
  'Given `only` and a list with an unknown id, a turned off member and a person of another business, then all three are skipped as `not_a_tech`'
);

select is(
  jsonb_build_array(pg_temp.asked('declined'),
    pg_temp.skipped('declined'),
    to_jsonb(pg_temp.offers(8))),
  jsonb_build_array(pg_temp.ids(pg_temp.mike()),
    jsonb_build_array(pg_temp.skip(pg_temp.dani(), 'answered')),
    to_jsonb(array['a1 declined', 'a2 open']::text[])),
  'Given `only` and a tech who declined this job, then they are skipped as `answered` and their answer stays'
);

select is(
  jsonb_build_array(pg_temp.asked('fresh'),
    to_jsonb((select value from kept where name = 'sent_at') = pg_temp.sent_at(9, pg_temp.dani())::text),
    to_jsonb((select value from kept where name = 'pushes')),
    to_jsonb(pg_temp.pushes(9, pg_temp.dani())::text)),
  jsonb_build_array(pg_temp.ids(pg_temp.dani()),
    to_jsonb(true),
    to_jsonb('1'::text),
    to_jsonb('1'::text)),
  'Given a listed tech whose open offer is less than 1 minute old, then they are in `askedTechIds` and get no second push'
);

select is(
  jsonb_build_array(pg_temp.asked('twice'),
    pg_temp.skipped('twice')),
  jsonb_build_array(pg_temp.ids(pg_temp.dani()),
    jsonb_build_array(pg_temp.skip(pg_temp.carlos(), 'unavailable'))),
  'Given a tech listed twice, then they are in `askedTechIds` or `skipped` once'
);

select is(
  jsonb_build_array(pg_temp.asked('later'),
    to_jsonb(jsonb_array_length(pg_temp.answer('later') -> 'offers')),
    to_jsonb(pg_temp.offers(11))),
  jsonb_build_array(pg_temp.ids(pg_temp.mike()),
    to_jsonb(2),
    to_jsonb(array['a1 open', 'a2 open']::text[])),
  'Given a job with an open offer from an earlier send, when another tech is sent it, then `offers` has both and `askedTechIds` only the new one'
);

select is(
  jsonb_build_array(pg_temp.answer('all_skipped') -> 'outcome',
    to_jsonb(pg_temp.offers(12)),
    to_jsonb((select status from jobs.jobs where id = pg_temp.job(12)))),
  jsonb_build_array(to_jsonb('no_techs'::text),
    '[]'::jsonb,
    to_jsonb('new'::text)),
  'Given `only` skips everyone, then the answer is 409 `no_techs`, no offer or event is saved and a new job stays new'
);

-- Old callers

select is(
  jsonb_build_array(pg_temp.answer('old_refused') -> 'outcome',
    pg_temp.answer('old_refused') -> 'tech_ids',
    to_jsonb(pg_temp.offers(13))),
  jsonb_build_array(to_jsonb('unavailable'::text),
    pg_temp.ids(pg_temp.carlos()),
    '[]'::jsonb),
  'Given no `only` and a listed tech who takes no offers, then the whole send is refused with 400 at `techIds.<n>`, as before'
);

select is(
  jsonb_build_array(pg_temp.asked('old_all'),
    pg_temp.skipped('old_all'),
    to_jsonb(pg_temp.offers(14))),
  jsonb_build_array(pg_temp.ids(pg_temp.dani(), pg_temp.mike(), pg_temp.carlos()),
    '[]'::jsonb,
    to_jsonb(array['a1 open', 'a2 open', 'a3 open']::text[])),
  'Given no `only` and no list, then everyone else who takes offers is asked, busy or not, and `skipped` is empty'
);

select is(
  jsonb_build_array(pg_temp.answer('three_args') -> 'outcome',
    pg_temp.answer('three_args') -> 'job' -> 'status',
    to_jsonb(pg_temp.offers(15))),
  jsonb_build_array(to_jsonb('sent'::text),
    to_jsonb('offered'::text),
    to_jsonb(array['a1 open']::text[])),
  'Given the 3-argument `dispatch.send_offers`, then it still answers as before'
);

-- Permissions

select is(
  jsonb_build_array(pg_temp.answer('no_assign') -> 'error'),
  jsonb_build_array(to_jsonb('42501'::text)),
  'Given a caller without `job.assign`, then the send is refused with `only` too'
);

select is(
  jsonb_build_array(pg_temp.asked('dispatcher_all'),
    pg_temp.skipped('dispatcher_all'),
    pg_temp.asked('dispatcher_listed'),
    pg_temp.skipped('dispatcher_listed')),
  -- Pat sends, so Olive (an owner may accept jobs) is one of everyone else.
  jsonb_build_array(pg_temp.ids(pg_temp.olive(), pg_temp.dani(), pg_temp.mike()),
    '[]'::jsonb,
    pg_temp.ids(pg_temp.dani()),
    jsonb_build_array(pg_temp.skip(pg_temp.carlos(), 'unavailable'))),
  'Given a caller with `job.assign` but not `job.view_all`, when the send has no list, then a tech who takes no offers is not in `skipped`; given they listed that tech, then it is'
);

-- has_function_privilege raises on a missing function, so look the two up first.
select is(
  (select coalesce(jsonb_agg(jsonb_build_array(p.pronargs,
            has_function_privilege('jovi_api', p.oid, 'execute'),
            has_function_privilege('anon', p.oid, 'execute'),
            has_function_privilege('authenticated', p.oid, 'execute')) order by p.pronargs), '[]'::jsonb)
     from pg_proc p where p.pronamespace = 'dispatch'::regnamespace and p.proname = 'send_offers'),
  '[[3, true, false, false], [4, true, false, false]]'::jsonb,
  'Given `jovi_api`, then it may run both functions; given `anon` or `authenticated`, then neither'
);

select * from finish();
rollback;
