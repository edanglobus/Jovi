-- B261 acceptance: turning a tech off closes their offers still waiting for an answer (taken,
-- nobody told); the job itself, other techs' offers and other businesses' offers stay.
-- Spec: agent-os/specs/2026-12-18-2312-tech-off-closes-offers
-- The API calls identity.disable_member, identity.enable_member and dispatch.send_offers as the
-- role jovi_api, with the caller's token claims set. Calls go through a pg_temp helper that
-- catches errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Ids: people and jobs end in 0002610000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000261' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ova() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dani() returns uuid language sql immutable as $$ select pg_temp.id('0000a2') $$;
create function pg_temp.tess() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a4') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
-- Job names map to hex: o1..o4 -> c1..c4, a1 -> d1, v1 -> d2, e1 -> e1.
create function pg_temp.job(n text) returns uuid language sql immutable as $$
  select pg_temp.id('0000' || case n when 'o1' then 'c1' when 'o2' then 'c2' when 'o3' then 'c3'
    when 'o4' then 'c4' when 'a1' then 'd1' when 'v1' then 'd2' else n end)
$$;

-- Fixtures, written as the database owner. Olive and Ova own Key Pro; Dani, Tess and Ann are its
-- techs. Bob owns Bob Locks, where Dani is a tech too.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15552612010', now()),
  (pg_temp.ova(), '+15552612011', now()),
  (pg_temp.dani(), '+15552612012', now()),
  (pg_temp.tess(), '+15552612013', now()),
  (pg_temp.ann(), '+15552612014', now()),
  (pg_temp.bob(), '+15552612020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15552612010', 'Olive'),
  (pg_temp.ova(), '+15552612011', 'Ova'),
  (pg_temp.dani(), '+15552612012', 'Dani'),
  (pg_temp.tess(), '+15552612013', 'Tess'),
  (pg_temp.ann(), '+15552612014', 'Ann'),
  (pg_temp.bob(), '+15552612020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000bd'), pg_temp.bob_locks(), 'owner', 'Owner'),
  (pg_temp.id('0000be'), pg_temp.bob_locks(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('0000ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000be'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ova(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.dani(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.tess(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true),
  (pg_temp.bob_locks(), pg_temp.dani(), pg_temp.id('0000be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0000e2'), pg_temp.bob_locks(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15552613333', 'Carla', '1 Main St', 3),
  (pg_temp.id('0000f2'), pg_temp.bob_locks(), '+15552613334', 'Cody', '2 Main St', 1);

-- Jobs, written straight in their state. Key Pro: o1 offered (Dani and Ann waiting) | o2 offered
-- (Dani waiting) | o3 offered (Dani declined) | o4 offered (no offer yet) | a1 accepted (Dani, by
-- offer) | v1 offered (Ova waiting). Bob Locks: e1 offered (Dani waiting).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       accepted_at, created_by)
  select pg_temp.job(j.n), j.business, j.customer, j.job_type, j.status, j.tech,
         '1 Main St, Austin', false, case when j.tech is not null then now() end, j.owner
    from (values
      ('o1', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'offered', null::uuid, pg_temp.olive()),
      ('o2', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'offered', null, pg_temp.olive()),
      ('o3', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'offered', null, pg_temp.olive()),
      ('o4', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'offered', null, pg_temp.olive()),
      ('a1', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'accepted', pg_temp.dani(), pg_temp.olive()),
      ('v1', pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'offered', null, pg_temp.olive()),
      ('e1', pg_temp.bob_locks(), pg_temp.id('0000f2'), pg_temp.id('0000e2'), 'offered', null, pg_temp.bob())
    ) as j (n, business, customer, job_type, status, tech, owner);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('o1'), pg_temp.dani(), pg_temp.olive(), null, null),
  (pg_temp.key_pro(), pg_temp.job('o1'), pg_temp.ann(), pg_temp.olive(), null, null),
  (pg_temp.key_pro(), pg_temp.job('o2'), pg_temp.dani(), pg_temp.olive(), null, null),
  (pg_temp.key_pro(), pg_temp.job('o3'), pg_temp.dani(), pg_temp.olive(), 'declined', now()),
  (pg_temp.key_pro(), pg_temp.job('a1'), pg_temp.dani(), pg_temp.olive(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('v1'), pg_temp.ova(), pg_temp.olive(), null, null),
  (pg_temp.bob_locks(), pg_temp.job('e1'), pg_temp.dani(), pg_temp.bob(), null, null);
grant usage on schema extensions to jovi_api;

-- Runs one API door as one caller; a failure answers {error: sqlstate} and rolls back only itself.
create function pg_temp.call(person uuid, door text, business uuid, arg uuid) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    if door = 'send_offers' then
      execute 'select dispatch.send_offers($1, $2, array[$3], null)' into answer
        using business, arg, pg_temp.dani();
    else
      execute format('select identity.%I($1, $2)', door) into answer using business, arg;
    end if;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- Reads as the database owner. An offer reads "answer answered" ("open no" while waiting).
create function pg_temp.offer(n text, tech uuid) returns text language sql as $$
  select coalesce(o.answer, 'open') || ' ' || case when o.answered_at is null then 'no' else 'yes' end
    from dispatch.job_offers o where o.job_id = pg_temp.job(n) and o.tech_id = tech
$$;
create function pg_temp.offers() returns text language sql as $$
  select string_agg(o.n || ' ' || o.who || ' ' || coalesce(pg_temp.offer(o.n, o.tech), 'none'), ', ' order by o.n, o.who)
    from (values ('o1', 'dani', pg_temp.dani()), ('o1', 'ann', pg_temp.ann()), ('o2', 'dani', pg_temp.dani()),
                 ('o3', 'dani', pg_temp.dani()), ('o4', 'dani', pg_temp.dani()), ('a1', 'dani', pg_temp.dani()),
                 ('v1', 'ova', pg_temp.ova()), ('e1', 'dani', pg_temp.dani())) o (n, who, tech)
$$;
create function pg_temp.state(n text) returns text language sql as $$
  select status || ' ' || coalesce(tech_id::text, 'no tech') from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.told() returns integer language sql as $$
  select (select count(*)::integer from messaging.notifications)
       + (select count(*)::integer from platform.outbox)
$$;

-- Every call is kept by name, with every offer, and how many notices and outbox rows exist.
create temp table answers (name text primary key, answer jsonb, offers text, told integer);
create function pg_temp.keep(name text, answer jsonb) returns void language sql as $$
  insert into answers values (name, answer, pg_temp.offers(), pg_temp.told())
$$;
create function pg_temp.answer(name text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = answer.name
$$;
create function pg_temp.offers_after(name text) returns text language sql as $$
  select a.offers from answers a where a.name = offers_after.name
$$;
create function pg_temp.told_after(name text) returns integer language sql as $$
  select a.told from answers a where a.name = told_after.name
$$;
-- One offer as it read right after a call, out of the kept list.
create function pg_temp.offer_after(name text, n text, who text) returns text language sql as $$
  select substring(pg_temp.offers_after(name) from n || ' ' || who || ' ([a-z]+ [a-z]+)')
$$;

select pg_temp.keep('before', null);
select pg_temp.keep('tess', pg_temp.call(pg_temp.tess(), 'disable_member', pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('bob', pg_temp.call(pg_temp.bob(), 'disable_member', pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('ova', pg_temp.call(pg_temp.olive(), 'disable_member', pg_temp.key_pro(), pg_temp.ova()));
select pg_temp.keep('dani', pg_temp.call(pg_temp.olive(), 'disable_member', pg_temp.key_pro(), pg_temp.dani()));
-- An offer left open by a turn off from before this change.
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  (pg_temp.key_pro(), pg_temp.job('o4'), pg_temp.dani(), pg_temp.olive());
select pg_temp.keep('again', pg_temp.call(pg_temp.olive(), 'disable_member', pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('on', pg_temp.call(pg_temp.olive(), 'enable_member', pg_temp.key_pro(), pg_temp.dani()));
select pg_temp.keep('resend', pg_temp.call(pg_temp.olive(), 'send_offers', pg_temp.key_pro(), pg_temp.job('o2')));

-- Turn off

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o1', 'dani'), pg_temp.offer_after('dani', 'o2', 'dani'))$$,
  $$values ('taken yes', 'taken yes')$$,
  'Given Dani has two offers waiting for an answer, when the owner turns Dani off, then both read taken with an answered time'
);

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o3', 'dani'), pg_temp.offer_after('dani', 'o2', 'dani'))$$,
  $$values ('declined yes', 'taken yes')$$,
  'Given Dani declined one offer, when the owner turns Dani off, then that offer still reads declined'
);

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o1', 'dani'), pg_temp.offer_after('dani', 'o1', 'ann'), pg_temp.state('o1'))$$,
  $$values ('taken yes', 'open no', 'offered no tech')$$,
  'Given Ann also has an offer waiting on the same job, when the owner turns Dani off, then Ann''s offer stays open and the job stays offered'
);

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o1', 'dani'), pg_temp.offer_after('dani', 'e1', 'dani'))$$,
  $$values ('taken yes', 'open no')$$,
  'Given Dani has an offer waiting in another business, when the owner of A turns Dani off, then that offer stays open'
);

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o1', 'dani'), pg_temp.told_after('dani') = pg_temp.told_after('ova'))$$,
  $$values ('taken yes', true)$$,
  'Given Dani''s offer closes, when the owner turns Dani off, then no one gets a notification and no outbox row is written'
);

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o2', 'dani'), pg_temp.answer('on') ->> 'outcome',
            pg_temp.answer('resend') ->> 'outcome', pg_temp.offer_after('resend', 'o2', 'dani'))$$,
  $$values ('taken yes', 'enabled', 'sent', 'open no')$$,
  'Given Dani''s offer closed and Dani is turned back on, when the owner sends the job to Dani again, then the offer is open again'
);

select results_eq(
  $$values (pg_temp.answer('again') ->> 'outcome', pg_temp.offer_after('again', 'o4', 'dani'))$$,
  $$values ('disabled', 'taken yes')$$,
  'Given Dani is already off with an offer still open from before this change, when the owner turns Dani off again, then the answer is disabled and that offer reads taken'
);

select results_eq(
  $$values (pg_temp.offer_after('dani', 'o2', 'dani'), pg_temp.state('a1'), pg_temp.offer_after('dani', 'a1', 'dani'))$$,
  $$values ('taken yes', 'new no tech', 'taken yes')$$,
  'Given Dani has an offer waiting and an accepted job, when the owner turns Dani off, then the offer reads taken and the job is new with no tech (B256 still holds)'
);

-- Permissions

select results_eq(
  $$values (pg_temp.answer('tess') ->> 'error', pg_temp.offers_after('tess') = pg_temp.offers_after('before'))$$,
  $$values ('42501', true)$$,
  'Given a tech of the business, when they try to turn Dani off, then the database rejects it and Dani''s offers stay open'
);

select results_eq(
  $$values (pg_temp.answer('bob') ->> 'error', pg_temp.offers_after('bob') = pg_temp.offers_after('before'))$$,
  $$values ('42501', true)$$,
  'Given the owner of B, when they try to turn off Dani of A, then the database rejects it and Dani''s offers stay open'
);

select results_eq(
  $$values (pg_temp.answer('ova') ->> 'outcome', pg_temp.offer_after('ova', 'v1', 'ova'))$$,
  $$values ('protected_member', 'open no')$$,
  'Given the owner turns off another owner, when the answer is protected_member, then that owner''s offers stay open'
);

-- The door is for identity.disable_member only.
select ok(
  to_regprocedure('dispatch.close_open_offers(uuid, uuid)') is not null
  and not has_function_privilege('jovi_api', 'dispatch.close_open_offers(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'dispatch.close_open_offers(uuid, uuid)', 'execute'),
  'Given the API role or a signed in person, when they call dispatch.close_open_offers, then they may not'
);

select * from finish();
rollback;
