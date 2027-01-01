-- B329 acceptance: the owner's get started checklist, each step done or not from the business's
-- own data, and one Hide kept per business. Spec: agent-os/specs/2026-12-22-1329-get-started
-- The API calls analytics.get_started(business) and analytics.hide_get_started(business) as the
-- role jovi_api, with the caller's token claims set. Doors the builder must match (the API maps
-- them to camelCase):
--   ok:            {"outcome": "ok", "steps": [{"key", "done"}] x5 in getStartedStepKeys order,
--                   "done_count", "all_done", "hidden", "show"}, show = not hidden and not all_done
--   not a member:  {"outcome": "not_found"} (API: 404), checked live, nothing saved
--   a member without business.manage, live: raises 42501 (API: 403), nothing saved
-- The signal doors identity/jobs/ledger.get_started_signals(business) are granted to no one;
-- only analytics.get_started reads them.
-- "After signup" here: a business made under session_replication_role = replica (no audit rows)
-- a day ago; what is done later through doors or plain writes leaves audit rows now.
begin;
create extension if not exists pgtap with schema extensions;
select plan(64);

grant usage on schema extensions to jovi_api;

-- Short ids: id('101') is a person, id('a01') a business, id('c..') a job.
create function pg_temp.id(t text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000003290' || t)::uuid
$$;

-- A phone from a short id: its hex read as a number.
create function pg_temp.phone(prefix text, t text) returns text language sql immutable as $$
  select prefix || lpad((('x' || lpad(t, 8, '0'))::bit(32)::int)::text, 4, '0')
$$;

create function pg_temp.person(t text, name text) returns void language sql as $$
  insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id(t), pg_temp.phone('+1555329', t), now());
  insert into identity.users (id, phone, name) values (pg_temp.id(t), pg_temp.phone('+1555329', t), name);
$$;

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

-- Runs a statement as `person` through the API role. A missing function or a refusal comes back
-- as {"error": sqlstate}, so it fails its own test and not the whole file.
create function pg_temp.call_as(person text, statement text, as_role text default 'jovi_api')
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute format('set local role %I', as_role);
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
end
$$;

create function pg_temp.read(person text, business text) returns jsonb language sql as $$
  select pg_temp.call_as(person, format('select analytics.get_started(%L)::jsonb', pg_temp.id(business)))
$$;
create function pg_temp.hide(person text, business text) returns jsonb language sql as $$
  select pg_temp.call_as(person, format('select analytics.hide_get_started(%L)::jsonb', pg_temp.id(business)))
$$;

-- The ok answer with these steps done.
create function pg_temp.want(j boolean, i boolean, c boolean, cl boolean, s boolean, hidden boolean)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'outcome', 'ok',
    'steps', jsonb_build_array(
      jsonb_build_object('key', 'job_types_and_split', 'done', j),
      jsonb_build_object('key', 'invite_tech', 'done', i),
      jsonb_build_object('key', 'create_job', 'done', c),
      jsonb_build_object('key', 'close_job', 'done', cl),
      jsonb_build_object('key', 'settle_up', 'done', s)),
    'done_count', j::int + i::int + c::int + cl::int + s::int,
    'all_done', j and i and c and cl and s,
    'hidden', hidden,
    'show', not hidden and not (j and i and c and cl and s))
$$;

create function pg_temp.step(answer jsonb, key text) returns boolean language sql immutable as $$
  select (s ->> 'done')::boolean from jsonb_array_elements(answer -> 'steps') s where s ->> 'key' = key
$$;

-- Hide rows of business a<n>; null when the table is missing.
create function pg_temp.hidden_rows(n text) returns int language plpgsql as $$
declare
  rows_found int;
begin
  execute 'select count(*)::int from analytics.get_started where business_id = $1' into rows_found
    using pg_temp.id('a' || n);
  return rows_found;
exception when others then
  return null;
end
$$;

-- A business made a day ago with no audit rows: owner, technician and dispatcher roles, the
-- owner, one job type and one customer. Its id is a<n>, its owner 1<n>.
create function pg_temp.old_business(n text) returns void language plpgsql as $$
begin
  perform pg_temp.person('1' || n, 'Owner ' || n);
  set local session_replication_role = replica;
  insert into identity.businesses (id, name, time_zone, default_tech_percent, created_at)
    values (pg_temp.id('a' || n), 'Locks ' || n, 'America/New_York', 35, now() - interval '1 day');
  insert into identity.roles (business_id, key, name) values
    (pg_temp.id('a' || n), 'owner', 'Owner'),
    (pg_temp.id('a' || n), 'technician', 'Technician'),
    (pg_temp.id('a' || n), 'dispatcher', 'Dispatcher');
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select r.business_id, r.id, p.key from identity.roles r, identity.permissions p
     where r.business_id = pg_temp.id('a' || n) and r.key = 'owner'
    union all
    select r.business_id, r.id, k from identity.roles r,
           unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
     where r.business_id = pg_temp.id('a' || n) and r.key = 'technician'
    union all
    select r.business_id, r.id, k from identity.roles r,
           unnest(array['job.create', 'job.assign', 'job.view_all', 'customer.view']) k
     where r.business_id = pg_temp.id('a' || n) and r.key = 'dispatcher';
  insert into identity.memberships (business_id, user_id, role_id)
    select r.business_id, pg_temp.id('1' || n), r.id from identity.roles r
     where r.business_id = pg_temp.id('a' || n) and r.key = 'owner';
  insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
    values (pg_temp.id('e' || n), pg_temp.id('a' || n), 'rekey', 'Rekey', 'key', 60);
  insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (pg_temp.id('f' || n), pg_temp.id('a' || n), pg_temp.phone('+1555777', n), 'Carla', '1 Main St', 1);
  set local session_replication_role = origin;
end
$$;

-- A member of business a<n> in role `role_key`, added with no audit row (not a step by itself
-- except invite_tech, which a tech member makes done).
create function pg_temp.member(n text, person text, role_key text) returns void language plpgsql as $$
begin
  perform pg_temp.person(person, 'Member ' || person);
  set local session_replication_role = replica;
  insert into identity.memberships (business_id, user_id, role_id, tech_percent)
    select r.business_id, pg_temp.id(person), r.id, case when role_key = 'technician' then 35 end
      from identity.roles r where r.business_id = pg_temp.id('a' || n) and r.key = role_key;
  set local session_replication_role = origin;
end
$$;

create function pg_temp.new_job(n text, job text) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.id(job), pg_temp.id('a' || n), pg_temp.id('f' || n), pg_temp.id('e' || n), '1 Main St',
          pg_temp.id('1' || n))
$$;

create function pg_temp.done(job text, tech text) returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(tech) where id = pg_temp.id(job);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(job);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(job);
  update jobs.jobs set status = 'done', amount_cents = 10000, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 35, tech_share_cents = 3500, business_share_cents = 6500,
         closed_at = now(), closed_by = pg_temp.id(tech)
   where id = pg_temp.id(job);
end
$$;

create function pg_temp.canceled(n text, job text, tech text) returns void language sql as $$
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(tech) where id = pg_temp.id(job);
  update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = pg_temp.id('1' || n),
         cancel_reason = 'Customer called off'
   where id = pg_temp.id(job);
$$;

create function pg_temp.invite(n text, phone text, expires timestamptz) returns uuid language sql as $$
  insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by)
  values (pg_temp.id('a' || n), phone, 'Tech ' || n, 35,
          decode(md5(n || phone) || md5(phone || n), 'hex'), expires, pg_temp.id('1' || n))
  returning id
$$;

select has_table('analytics', 'get_started', 'analytics.get_started exists');
select has_function('analytics', 'get_started', array['uuid'], 'analytics.get_started(business) exists');
select has_function('analytics', 'hide_get_started', array['uuid'],
  'analytics.hide_get_started(business) exists');
select has_function('identity', 'get_started_signals', array['uuid'],
  'identity.get_started_signals(business) exists');
select has_function('jobs', 'get_started_signals', array['uuid'],
  'jobs.get_started_signals(business) exists');
select has_function('ledger', 'get_started_signals', array['uuid'],
  'ledger.get_started_signals(business) exists');

-- Read the checklist ---------------------------------------------------------------------------

-- A01: Olive signs up like the app does: create the business, then load the trade pack.
select pg_temp.person('101', 'Olive');
create temp table pack as select '[
  {"key": "rekey", "name": "Rekey", "icon": "key", "duration_minutes": 60, "price_min_cents": null,
   "price_max_cents": null, "fields": []},
  {"key": "car_lockout", "name": "Car lockout", "icon": "car", "duration_minutes": 30,
   "price_min_cents": null, "price_max_cents": null, "fields": []}
]'::jsonb as job_types;
grant select on pack to jovi_api;
select pg_temp.as_caller(pg_temp.id('101'));
select identity.create_business(pg_temp.id('a01'), 'Fresh Locks', 'America/New_York', 35::smallint);
-- Signup a minute ago: the pack load below (its own request) is then later than created_at, so
-- only its trade_pack skip keeps the step not done. One transaction has one now().
select pg_temp.as_owner();
set local session_replication_role = replica;
update identity.businesses set created_at = now() - interval '1 minute' where id = pg_temp.id('a01');
set local session_replication_role = origin;
select pg_temp.as_caller(pg_temp.id('101'));
select jobs.load_trade_pack(pg_temp.id('a01'), 'locksmith', (select job_types from pack));
select pg_temp.as_owner();

create temp table fresh as select pg_temp.read('101', 'a01') as answer;
select is(
  (select answer from fresh),
  pg_temp.want(false, false, false, false, false, false),
  'Given a business just created by signup (trade pack job types, default split), when the owner reads get started, then all 5 steps are in order and not done, `doneCount` 0, `allDone` false, `hidden` false, `show` true'
);
select is(
  (select pg_temp.step(answer, 'job_types_and_split') from fresh),
  false,
  'Given the job types and split loaded at signup, when the owner reads get started, then `job_types_and_split` is not done (signup itself does not count)'
);

-- Job type saves after signup: a02 edit, a03 add, a04 archive, a05 a job type's tech percent.
select pg_temp.old_business(n) from unnest(array['02', '03', '04', '05', '06', '07']) n;
select pg_temp.call_as('102', format('select jobs.edit_job_type(%L, %L, %L)', pg_temp.id('a02'), pg_temp.id('e02'), '{"name": "Rekey a lock"}'));
select pg_temp.call_as('103', format('select jobs.add_job_type(%L, %L, %L, 30, null, null)', pg_temp.id('a03'), 'Safe', 'key'));
select pg_temp.call_as('104', format('select jobs.archive_job_type(%L, %L)', pg_temp.id('a04'), pg_temp.id('e04')));
select pg_temp.call_as('105', format('select jobs.set_job_type_percent(%L, %L, 40::smallint)', pg_temp.id('a05'), pg_temp.id('e05')));
select results_eq(
  $$select pg_temp.step(pg_temp.read('1' || n, 'a' || n), 'job_types_and_split')
      from unnest(array['02', '03', '04', '05']) with ordinality u(n, k) order by k$$,
  $$values (true), (true), (true), (true)$$,
  'Given the owner edits a job type, adds one, archives one or sets a job type''s tech percent after signup, when they read get started, then `job_types_and_split` is done'
);

-- Split saves after signup: a06 the business default, a07 a tech's percent.
select pg_temp.member('07', '207', 'technician');
select pg_temp.call_as('106', format('select identity.set_business_split(%L, 45::smallint)', pg_temp.id('a06')));
select pg_temp.call_as('107', format('select identity.set_member_percent(%L, %L, 50::smallint, false)', pg_temp.id('a07'), pg_temp.id('207')));
select results_eq(
  $$select pg_temp.step(pg_temp.read('1' || n, 'a' || n), 'job_types_and_split')
      from unnest(array['06', '07']) with ordinality u(n, k) order by k$$,
  $$values (true), (true)$$,
  'Given the owner changes the business default split or a tech''s percent after signup, when they read get started, then `job_types_and_split` is done'
);

-- Invites: a08 expired, a09 used, a0a replaced (soft deleted). No tech joined any of them.
select pg_temp.old_business(n) from unnest(array['08', '09', '0a']) n;
select pg_temp.invite('08', '+15553290801', now() - interval '1 hour');
select pg_temp.person('209', 'Ivy');
create temp table later_invites as
  select pg_temp.invite('09', '+15553290901', now() + interval '1 day') as used,
         pg_temp.invite('0a', '+15553291001', now() + interval '1 day') as replaced;
update identity.invites set used_by = pg_temp.id('209'), used_at = now()
 where id = (select used from later_invites);
update identity.invites set deleted_at = now()
 where id = (select replaced from later_invites);
select results_eq(
  $$select pg_temp.read('1' || n, 'a' || n)
      from unnest(array['08', '09', '0a']) with ordinality u(n, k) order by k$$,
  $$values (pg_temp.want(false, true, false, false, false, false)),
           (pg_temp.want(false, true, false, false, false, false)),
           (pg_temp.want(false, true, false, false, false, false))$$,
  'Given the owner made an invite, when they read get started, then `invite_tech` is done, also after the invite expired, was used or was replaced'
);

-- a13: a tech joins by invite; a disabled tech rejoins at a new percent. a14: a tech member, no invite.
select pg_temp.old_business(n) from unnest(array['13', '14']) n;
select pg_temp.person('213', 'Nia');
select pg_temp.member('13', '313', 'technician');
set local session_replication_role = replica;
update identity.memberships set active = false
 where business_id = pg_temp.id('a13') and user_id = pg_temp.id('313');
set local session_replication_role = origin;
create temp table joins as
  select pg_temp.invite('13', '+15553291301', now() + interval '1 day') as fresh,
         pg_temp.invite('13', '+15553291302', now() + interval '1 day') as back;
update identity.invites set tech_percent = 40 where id = (select back from joins);
select pg_temp.call_as(who, format('select identity.join_invite(%L::bytea)', i.token_hash))
  from (values ('213', (select fresh from joins)), ('313', (select back from joins))) v(who, invite)
  join identity.invites i on i.id = v.invite;
select pg_temp.member('14', '214', 'technician');
select results_eq(
  $$select (select tech_percent from identity.memberships
             where business_id = pg_temp.id('a13') and user_id = pg_temp.id('313') and active),
           pg_temp.step(pg_temp.read('113', 'a13'), 'job_types_and_split')$$,
  $$values (40::smallint, false)$$,
  'Given a tech joins by invite or a disabled tech rejoins at a new percent, when the owner reads get started, then `job_types_and_split` is not done (a join is not a split save)'
);
select is(
  pg_temp.read('114', 'a14'),
  pg_temp.want(false, true, false, false, false, false),
  'Given a tech is a member and no invite was ever made, when the owner reads get started, then `invite_tech` is done'
);

-- Jobs: a0b one job canceled, a0c one job deleted.
select pg_temp.old_business(n) from unnest(array['0b', '0c']) n;
select pg_temp.member('0b', '20b', 'technician');
select pg_temp.new_job('0b', 'c0b');
select pg_temp.canceled('0b', 'c0b', '20b');
select pg_temp.new_job('0c', 'c0c');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('c0c');
select results_eq(
  $$select pg_temp.step(pg_temp.read('1' || n, 'a' || n), 'create_job')
      from unnest(array['0b', '0c']) with ordinality u(n, k) order by k$$,
  $$values (true), (true)$$,
  'Given a job was created, when the owner reads get started, then `create_job` is done, also after it was canceled or deleted'
);

-- a0d: one job closed as done. a0b above: one job only canceled.
select pg_temp.old_business('0d');
select pg_temp.member('0d', '20d', 'technician');
select pg_temp.new_job('0d', 'c0d');
select pg_temp.done('c0d', '20d');
select results_eq(
  $$select pg_temp.step(pg_temp.read('10d', 'a0d'), 'close_job'),
           pg_temp.step(pg_temp.read('10b', 'a0b'), 'close_job')$$,
  $$values (true, false)$$,
  'Given a job was closed as done, when the owner reads get started, then `close_job` is done; a job only canceled leaves it not done'
);

-- a0e: a settle-up closed for its tech.
select pg_temp.old_business('0e');
select pg_temp.member('0e', '20e', 'technician');
insert into ledger.settlements (business_id, tech_id, amount_cents, entry_count, closed_by)
  values (pg_temp.id('a0e'), pg_temp.id('20e'), -3500, 1, pg_temp.id('10e'));
select is(
  pg_temp.step(pg_temp.read('10e', 'a0e'), 'settle_up'),
  true,
  'Given a settle-up was closed for a tech, when the owner reads get started, then `settle_up` is done'
);

-- a0f: an invite and a job created, nothing else.
select pg_temp.old_business('0f');
select pg_temp.invite('0f', '+15553291501', now() + interval '1 day');
select pg_temp.new_job('0f', 'c0f');
create temp table two_steps as select pg_temp.read('10f', 'a0f') as answer;
select is(
  (select answer from two_steps),
  pg_temp.want(false, true, true, false, false, false),
  'Given 2 steps are done, when the owner reads get started, then `doneCount` is 2 and `show` is true'
);

-- a10: every step.
select pg_temp.old_business('10');
select pg_temp.call_as('110', format('select jobs.edit_job_type(%L, %L, %L)', pg_temp.id('a10'), pg_temp.id('e10'), '{"name": "Rekey a lock"}'));
select pg_temp.invite('10', '+15553291601', now() + interval '1 day');
select pg_temp.member('10', '210', 'technician');
select pg_temp.new_job('10', 'c10');
select pg_temp.done('c10', '210');
insert into ledger.settlements (business_id, tech_id, amount_cents, entry_count, closed_by)
  values (pg_temp.id('a10'), pg_temp.id('210'), -3500, 1, pg_temp.id('110'));
select is(
  pg_temp.read('110', 'a10'),
  pg_temp.want(true, true, true, true, true, false),
  'Given all 5 steps are done, when the owner reads get started, then `doneCount` is 5, `allDone` true and `show` false'
);

select is(
  pg_temp.read('101', 'a01'),
  pg_temp.want(false, false, false, false, false, false),
  'Given business B has jobs, invites and settle-ups, when the owner of business A (none) reads A''s get started, then no step of A is done'
);

-- Hide ----------------------------------------------------------------------------------------

-- a0f (2 steps done). A second manager: Oscar, also an owner.
select pg_temp.member('0f', '30f', 'owner');
create temp table first_hide as select pg_temp.hide('10f', 'a0f') as answer;
select is(
  (select answer from first_hide),
  pg_temp.want(false, true, true, false, false, true),
  'Given the card shows, when the owner hides it, then the answer is 200 with `hidden` true and `show` false, and the steps unchanged'
);

select is(
  pg_temp.read('30f', 'a0f') -> 'hidden',
  'true'::jsonb,
  'Given the owner hid it, when anyone with `business.manage` reads get started later, then `hidden` is true (kept for the business)'
);

-- The first hide time is set back, so a second hide that wrote it again would show.
do $$
begin
  set local session_replication_role = replica;
  execute 'update analytics.get_started set hidden_at = ''2026-01-01 12:00Z'' where business_id = $1'
    using pg_temp.id('a0f');
  set local session_replication_role = origin;
exception when others then
  set local session_replication_role = origin;
end
$$;
create temp table audit_before as
  select count(*)::int as n from audit.log where business_id = pg_temp.id('a0f');
create temp table second_hide as select pg_temp.hide('10f', 'a0f') as answer;
create function pg_temp.first_hidden_at() returns timestamptz language plpgsql as $$
declare
  at timestamptz;
begin
  execute 'select hidden_at from analytics.get_started where business_id = $1' into at using pg_temp.id('a0f');
  return at;
exception when others then
  return null;
end
$$;
select results_eq(
  $$select (select answer from second_hide) = (select answer from first_hide),
           pg_temp.first_hidden_at() = '2026-01-01 12:00Z'::timestamptz,
           (select count(*)::int from audit.log where business_id = pg_temp.id('a0f')) - (select n from audit_before),
           pg_temp.hidden_rows('0f')$$,
  $$values (true, true, 0, 1)$$,
  'Given it is hidden, when the owner hides it again, then the answer is the same 200, the first hide time is kept and no second audit row is written'
);

select results_eq(
  $$select table_name, actor_user_id from audit.log
     where business_id = pg_temp.id('a0f') and table_name = 'analytics.get_started'$$,
  $$values ('analytics.get_started'::text, pg_temp.id('10f'))$$,
  'Given the owner hides it, when it saves, then the audit log has one row for `analytics.get_started` with the owner as actor'
);

select pg_temp.member('0f', '20f', 'technician');
select pg_temp.done('c0f', '20f');
select is(
  pg_temp.read('10f', 'a0f'),
  pg_temp.want(false, true, true, true, false, true),
  'Given it is hidden, when more steps get done, then the steps still read from data (hidden only changes `show`)'
);

-- Permissions ---------------------------------------------------------------------------------

-- a11: Olive's business with a tech and a dispatcher.
select pg_temp.old_business('11');
select pg_temp.member('11', '211', 'technician');
select pg_temp.member('11', '311', 'dispatcher');
select results_eq(
  $$select pg_temp.read('211', 'a11') ->> 'error', pg_temp.hide('211', 'a11') ->> 'error',
           pg_temp.read('311', 'a11') ->> 'error', pg_temp.hide('311', 'a11') ->> 'error',
           pg_temp.hidden_rows('11')$$,
  $$values ('42501', '42501', '42501', '42501', 0)$$,
  'Given a tech or dispatcher of business A (no `business.manage`), when they read or hide A''s get started, then they get 403 `permission_denied` and nothing is saved'
);

-- a12: the owner's role lost business.manage after the token was issued.
select pg_temp.old_business('12');
update identity.role_permissions set deleted_at = now()
 where business_id = pg_temp.id('a12') and permission_key = 'business.manage';
select results_eq(
  $$select pg_temp.read('112', 'a12') ->> 'error', pg_temp.hide('112', 'a12') ->> 'error',
           pg_temp.hidden_rows('12')$$,
  $$values ('42501', '42501', 0)$$,
  'Given the owner lost `business.manage` after the token was issued, when they read or hide, then they get 403 (checked live)'
);

-- The owner of a10 reads and hides a11.
select results_eq(
  $$select pg_temp.read('110', 'a11'), pg_temp.hide('110', 'a11'), pg_temp.hidden_rows('11')$$,
  $$values ('{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}'::jsonb, 0)$$,
  'Given the owner of business B, when they read or hide business A''s get started, then they get 404 `not_found` and A is not hidden'
);

-- Olive owns a01 and a0f has a hide row: as the app (authenticated) and as the API role.
select results_eq(
  $$select (select relrowsecurity from pg_class where oid = to_regclass('analytics.get_started')),
           pg_temp.call_as('10f', 'select to_jsonb(count(*)) from analytics.get_started', 'authenticated') ->> 'error',
           pg_temp.call_as('10f', format('with x as (insert into analytics.get_started (business_id, hidden_at, hidden_by) values (%L, now(), %L) returning 1) select to_jsonb(count(*)) from x', pg_temp.id('a01'), pg_temp.id('101')), 'authenticated') ->> 'error',
           pg_temp.call_as('10f', 'select to_jsonb(count(*)) from analytics.get_started') ->> 'error',
           pg_temp.call_as('10f', format('with x as (update analytics.get_started set hidden_at = null where business_id = %L returning 1) select to_jsonb(count(*)) from x', pg_temp.id('a0f'))) ->> 'error'$$,
  $$values (true, '42501', '42501', '42501', '42501')$$,
  'Given the database (RLS, no grants), when a member of any business selects or writes `analytics.get_started` directly, then they see and change nothing'
);

select results_eq(
  $$select f, to_regprocedure(f) is not null,
           (select coalesce(array_agg(r order by r), '{}')
              from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
             where to_regprocedure(f) is not null
               and has_function_privilege(r, to_regprocedure(f)::oid, 'EXECUTE'))
      from unnest(array['identity.get_started_signals(uuid)', 'jobs.get_started_signals(uuid)',
                        'ledger.get_started_signals(uuid)']) f order by f$$,
  $$values ('identity.get_started_signals(uuid)', true, '{}'::text[]),
           ('jobs.get_started_signals(uuid)', true, '{}'::text[]),
           ('ledger.get_started_signals(uuid)', true, '{}'::text[])$$,
  'Given the 3 signal doors, when grants are read, then they exist and no role may run them'
);

-- Owner 110 (business a10) calls the doors for a0f directly, as the API role and as the app.
select results_eq(
  $$select pg_temp.call_as('110', format('select to_jsonb(%s(%L))', f, pg_temp.id('a0f')), r) ->> 'error'
      from unnest(array['identity.get_started_signals', 'jobs.get_started_signals',
                        'ledger.get_started_signals']) f,
           unnest(array['jovi_api', 'authenticated']) r
     order by f, r$$,
  $$values ('42501'), ('42501'), ('42501'), ('42501'), ('42501'), ('42501')$$,
  'Given a member of business B, when they call `identity.get_started_signals`, `jobs.get_started_signals` or `ledger.get_started_signals` for business A directly, then they are refused'
);

-- Confirm setup (B471) ------------------------------------------------------------------------
-- Spec: agent-os/specs/2026-12-23-0043-trade-packs. analytics.confirm_get_started_setup(business)
-- answers like analytics.hide_get_started and keeps the first time in setup_confirmed_at.

create function pg_temp.confirm(person text, business text) returns jsonb language sql as $$
  select pg_temp.call_as(person, format('select analytics.confirm_get_started_setup(%L)::jsonb', pg_temp.id(business)))
$$;

-- A time column of business a<n>'s row; null when the row or the column is missing.
create function pg_temp.time_of(n text, col text) returns timestamptz language plpgsql as $$
declare
  at timestamptz;
begin
  execute format('select %I from analytics.get_started where business_id = $1', col) into at
    using pg_temp.id('a' || n);
  return at;
exception when others then
  return null;
end
$$;

-- Sets a kept time back, with no audit row, so a call that wrote it again would show.
create function pg_temp.set_back(n text, col text) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  execute format('update analytics.get_started set %I = ''2026-01-01 12:00Z'' where business_id = $1', col)
    using pg_temp.id('a' || n);
  set local session_replication_role = origin;
exception when others then
  set local session_replication_role = origin;
end
$$;

create function pg_temp.audit_rows(n text) returns int language sql as $$
  select count(*)::int from audit.log where business_id = pg_temp.id('a' || n)
$$;

select has_column('analytics', 'get_started', 'setup_confirmed_at',
  'analytics.get_started keeps when setup was confirmed');
select has_function('analytics', 'confirm_get_started_setup', array['uuid'],
  'analytics.confirm_get_started_setup(business) exists');

-- a15 is confirmed, a16 never, a17 confirmed then hidden, a18 hidden then confirmed.
select pg_temp.old_business(n) from unnest(array['15', '16', '17', '18']) n;
select pg_temp.member('15', '315', 'owner');

create temp table first_confirm as select pg_temp.confirm('115', 'a15') as answer;
select is(
  (select answer from first_confirm),
  pg_temp.want(true, false, false, false, false, false),
  'Given a new business with nothing changed, when the owner confirms setup, then the answer is 200, `job_types_and_split` is done, `doneCount` is 1, and the other steps are unchanged'
);

select results_eq(
  $$select actor_user_id from audit.log
     where business_id = pg_temp.id('a15') and table_name = 'analytics.get_started'$$,
  $$values (pg_temp.id('115'))$$,
  'Given the owner confirms, then the audit log has one row for `analytics.get_started` with the owner as actor'
);

-- A hide makes a row too: a row alone must not count as confirmed.
create temp table not_confirmed as select pg_temp.read('116', 'a16') as fresh;
select pg_temp.hide('116', 'a16');
select results_eq(
  $$select (select fresh from not_confirmed), pg_temp.read('116', 'a16')$$,
  $$values (pg_temp.want(false, false, false, false, false, false),
            pg_temp.want(false, false, false, false, false, true))$$,
  'Given a new business that was not confirmed, when the owner reads get started, then `job_types_and_split` is still not done'
);

select is(
  pg_temp.read('315', 'a15'),
  pg_temp.want(true, false, false, false, false, false),
  'Given a confirmed business, when the owner reads get started later, then the step is still done'
);

select pg_temp.set_back('15', 'setup_confirmed_at');
create temp table confirm_audit as select pg_temp.audit_rows('15') as n;
create temp table second_confirm as select pg_temp.confirm('115', 'a15') as answer;
select results_eq(
  $$select (select answer from second_confirm),
           pg_temp.time_of('15', 'setup_confirmed_at'),
           pg_temp.audit_rows('15') - (select n from confirm_audit),
           pg_temp.hidden_rows('15')$$,
  $$values (pg_temp.want(true, false, false, false, false, false), '2026-01-01 12:00Z'::timestamptz, 0, 1)$$,
  'Given a confirmed business, when the owner confirms again, then the answer is the same, the first time is kept, and no second audit row is written'
);

select pg_temp.confirm('117', 'a17');
select pg_temp.set_back('17', 'setup_confirmed_at');
create temp table hide_confirmed as select pg_temp.hide('117', 'a17') as answer;
select results_eq(
  $$select (select answer from hide_confirmed), pg_temp.time_of('17', 'hidden_at') is not null,
           pg_temp.time_of('17', 'setup_confirmed_at')$$,
  $$values (pg_temp.want(true, false, false, false, false, true), true, '2026-01-01 12:00Z'::timestamptz)$$,
  'Given a confirmed business, when the owner hides the card, then `hidden` is true and the step stays done'
);

select pg_temp.hide('118', 'a18');
select pg_temp.set_back('18', 'hidden_at');
create temp table confirm_hidden as select pg_temp.confirm('118', 'a18') as answer;
select results_eq(
  $$select (select answer from confirm_hidden), pg_temp.time_of('18', 'hidden_at'),
           pg_temp.time_of('18', 'setup_confirmed_at') is not null$$,
  $$values (pg_temp.want(true, false, false, false, false, true), '2026-01-01 12:00Z'::timestamptz, true)$$,
  'Given a hidden card, when the owner confirms, then the step is done, `hidden` stays true and the first hide time is kept'
);

create temp table hide_audit as select pg_temp.audit_rows('18') as n;
create temp table hide_again as select pg_temp.hide('118', 'a18') as answer;
select results_eq(
  $$select (select answer from hide_again), pg_temp.time_of('18', 'hidden_at'),
           pg_temp.audit_rows('18') - (select n from hide_audit)$$,
  $$values (pg_temp.want(true, false, false, false, false, true), '2026-01-01 12:00Z'::timestamptz, 0)$$,
  'Given a hidden and confirmed business, when the owner hides again, then the first hide time is kept and no audit row is written'
);

select results_eq(
  $$select pg_temp.step(pg_temp.read('115', 'a15'), 'job_types_and_split'),
           pg_temp.step(pg_temp.read('116', 'a16'), 'job_types_and_split')$$,
  $$values (true, false)$$,
  'Given business A is confirmed, when the owner of business B reads B''s get started, then B''s step is not done'
);

-- a11 has a tech (211) and a dispatcher (311); a12's owner lost business.manage above.
select results_eq(
  $$select pg_temp.confirm('211', 'a11') ->> 'error', pg_temp.confirm('311', 'a11') ->> 'error',
           pg_temp.hidden_rows('11')$$,
  $$values ('42501', '42501', 0)$$,
  'Given a tech or dispatcher of business A (no `business.manage`), when they confirm A''s setup, then they get 403 `permission_denied` and nothing is saved'
);
select results_eq(
  $$select pg_temp.confirm('112', 'a12') ->> 'error', pg_temp.hidden_rows('12')$$,
  $$values ('42501', 0)$$,
  'Given the owner lost `business.manage` after the token was issued, when they confirm, then they get 403 (checked live)'
);
select results_eq(
  $$select pg_temp.confirm('110', 'a11'), pg_temp.hidden_rows('11'),
           pg_temp.step(pg_temp.read('111', 'a11'), 'job_types_and_split')$$,
  $$values ('{"outcome": "not_found"}'::jsonb, 0, false)$$,
  'Given the owner of business B, when they confirm business A''s setup, then they get 404 `not_found` and A is not confirmed'
);

select is(
  (select array_agg(r order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
    where has_function_privilege(r, to_regprocedure('analytics.confirm_get_started_setup(uuid)')::oid, 'EXECUTE')),
  array['jovi_api'],
  'Given the new database function, then only `jovi_api` may run it'
);

-- Steps needed (B537) ------------------------------------------------------------------------
-- Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade. analytics.get_started_needed(business)
-- answers like analytics.get_started, without invite_tech and settle_up while the business's
-- works_alone is true and invite_tech is not done; the counts and show follow.

create function pg_temp.needed(person text, business text) returns jsonb language sql as $$
  select pg_temp.call_as(person, format('select analytics.get_started_needed(%L)::jsonb', pg_temp.id(business)))
$$;

-- The ok answer with only the 3 steps of an owner who works alone.
create function pg_temp.want_alone(j boolean, c boolean, cl boolean, hidden boolean)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'outcome', 'ok',
    'steps', jsonb_build_array(
      jsonb_build_object('key', 'job_types_and_split', 'done', j),
      jsonb_build_object('key', 'create_job', 'done', c),
      jsonb_build_object('key', 'close_job', 'done', cl)),
    'done_count', j::int + c::int + cl::int,
    'all_done', j and c and cl,
    'hidden', hidden,
    'show', not hidden and not (j and c and cl))
$$;

-- Saves works_alone with no audit row; does nothing before the column is there (is_alone says so).
create function pg_temp.set_alone(n text, answer boolean) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  execute 'update identity.businesses set works_alone = $1 where id = $2' using answer, pg_temp.id('a' || n);
  set local session_replication_role = origin;
exception when undefined_column then
  set local session_replication_role = origin;
end
$$;
create function pg_temp.is_alone(n text) returns text language sql as $$
  select to_jsonb(b) ->> 'works_alone' from identity.businesses b where b.id = pg_temp.id('a' || n)
$$;

-- a21 alone with a job; a22 alone with its 3 done; a23 said no and a24 nothing, a job each.
select pg_temp.old_business(n) from unnest(array['21', '22', '23', '24', '25', '26', '27', '28']) n;
select pg_temp.set_alone(n, true) from unnest(array['21', '22', '25', '26', '27', '28']) n;
select pg_temp.set_alone('23', false);
select pg_temp.new_job(n, 'c' || n) from unnest(array['21', '22', '23', '24']) n;

select is(
  pg_temp.needed('121', 'a21'),
  pg_temp.want_alone(false, true, false, false),
  'Given an owner who is alone and never invited anyone, then the steps are job types and split, create a job, close a job, in this order, and `doneCount` counts only these'
);
select results_eq(
  $$select pg_temp.is_alone('21'), pg_temp.read('121', 'a21')$$,
  $$values ('true', pg_temp.want(false, false, true, false, false, false))$$,
  'Given an app that sends no `steps`, when an owner who is alone reads get started, then the answer has all 5 steps, counted over 5'
);

select pg_temp.confirm('122', 'a22');
select pg_temp.done('c22', '122');
select is(
  pg_temp.needed('122', 'a22'),
  pg_temp.want_alone(true, true, true, false),
  'Given alone and these 3 are done, then `allDone` is true and `show` is false'
);
select pg_temp.invite('22', '+15553292201', now() + interval '1 day');
select is(
  pg_temp.needed('122', 'a22'),
  pg_temp.want(true, true, true, true, false, false),
  'Given alone and the 3 done, when a tech is invited, then `doneCount` is 4 of 5 and `show` is true'
);

select results_eq(
  $$select pg_temp.needed('1' || n, 'a' || n), pg_temp.read('1' || n, 'a' || n)
      from unnest(array['23', '24']) with ordinality u(n, k) order by k$$,
  $$select a, a from (values (1, pg_temp.want(false, false, true, false, false, false)),
                             (2, pg_temp.want(false, false, true, false, false, false))) v(k, a) order by k$$,
  'Given `worksAlone` false or left out, then all 5 steps come, the same answer as without `steps`'
);

-- Invites: a25 open, a08 expired, a09 used, a0a replaced. Techs: a14 is a member, a26 was one.
select pg_temp.set_alone(n, true) from unnest(array['08', '09', '0a', '14']) n;
select pg_temp.invite('25', '+15553292501', now() + interval '1 day');
select pg_temp.member('26', '226', 'technician');
update identity.memberships set active = false, deleted_at = now()
 where business_id = pg_temp.id('a26') and user_id = pg_temp.id('226');
select results_eq(
  $$select n, pg_temp.is_alone(n), pg_temp.needed('1' || n, 'a' || n)
      from unnest(array['25', '08', '09', '0a', '14', '26']) with ordinality u(n, k) order by k$$,
  $$select n, 'true', pg_temp.want(false, true, false, false, false, false)
      from unnest(array['25', '08', '09', '0a', '14', '26']) with ordinality u(n, k) order by k$$,
  'Given alone, when an invite was made (open, expired, used or replaced) or a tech is or was a member, then all 5 come, `invite_tech` done and `settle_up` open'
);

select pg_temp.hide('127', 'a27');
create temp table alone_hidden as select pg_temp.needed('127', 'a27') as answer;
select pg_temp.invite('27', '+15553292701', now() + interval '1 day');
select results_eq(
  $$select (select answer from alone_hidden), pg_temp.needed('127', 'a27')$$,
  $$values (pg_temp.want_alone(false, false, false, true), pg_temp.want(false, true, false, false, false, true))$$,
  'Given alone and hidden, when a tech is invited, then `hidden` stays true and `show` false'
);

create temp table alone_confirm as select pg_temp.confirm('128', 'a28') as answer;
select results_eq(
  $$select pg_temp.is_alone('28'), (select answer from alone_confirm), pg_temp.hide('128', 'a28')$$,
  $$values ('true', pg_temp.want(true, false, false, false, false, false),
            pg_temp.want(true, false, false, false, false, true))$$,
  'Given alone, when the owner hides the card or confirms setup, then the answer still has all 5 steps'
);

-- a01 is Olive's: it never said. a21 is alone.
select is(
  pg_temp.needed('101', 'a01'),
  pg_temp.want(false, false, false, false, false, false),
  'Given business B is alone, when the owner of A reads A''s get started, then A''s steps are not changed by it'
);

-- a11 has a tech (211) and a dispatcher (311); a12's owner lost business.manage; 110 owns a10.
select results_eq(
  $$select pg_temp.needed('211', 'a11') ->> 'error', pg_temp.needed('311', 'a11') ->> 'error'$$,
  $$values ('42501', '42501')$$,
  'Given a tech or dispatcher of business A (no `business.manage`), when they read get started with `steps=needed`, then they get 403 `permission_denied`'
);
select is(
  pg_temp.needed('112', 'a12') ->> 'error', '42501',
  'Given the owner lost `business.manage` after the token was issued, when they read with `steps=needed`, then they get 403 (checked live)'
);
select is(
  pg_temp.needed('110', 'a11'), '{"outcome": "not_found"}'::jsonb,
  'Given the owner of business B, when they read with `steps=needed` for business A, then they get 404 `not_found`'
);

select results_eq(
  $$select f, array(select r from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
                     where has_function_privilege(r, to_regprocedure(f)::oid, 'EXECUTE') order by r)
      from unnest(array['analytics.get_started_needed(uuid)', 'identity.get_started_signals(uuid)']) f order by f$$,
  $$values ('analytics.get_started_needed(uuid)', array['jovi_api']),
           ('identity.get_started_signals(uuid)', array[]::text[])$$,
  'Given the changed and new database functions, then only `jovi_api` may run `analytics.get_started_needed`, and no app role `identity.get_started_signals`'
);

-- The business's address (B994) ----------------------------------------------------------------
-- Spec: agent-os/specs/2027-01-01-2230-first-steps-address

create function pg_temp.with_address(person text, business text) returns jsonb language sql as $$
  select pg_temp.call_as(person, format('select analytics.get_started_with_address(%L)::jsonb', pg_temp.id(business)))
$$;
-- "key:done" of each step, then the count, all done and show.
create function pg_temp.short(answer jsonb) returns text language sql as $$
  select (select string_agg((s.step ->> 'key') || ':' || (s.step ->> 'done'), ' ' order by s.n)
            from jsonb_array_elements(answer -> 'steps') with ordinality s(step, n))
         || ' | ' || concat_ws(' ', answer ->> 'done_count', answer ->> 'all_done', answer ->> 'show')
$$;
select pg_temp.old_business(n) from unnest(array['31', '32']) n;
select pg_temp.set_alone('32', true);
select pg_temp.new_job('32', 'c32');
select pg_temp.confirm('132', 'a32');
select pg_temp.done('c32', '132');

select is(
  pg_temp.short(pg_temp.with_address('131', 'a31')),
  'job_types_and_split:false add_address:false invite_tech:false create_job:false close_job:false settle_up:false | 0 false true',
  'Given a business with no address, then the address is the second step, not done'
);
select is(
  pg_temp.short(pg_temp.with_address('132', 'a32')),
  'job_types_and_split:true add_address:false create_job:true close_job:true | 3 false true',
  'Given an owner who works alone with all else done, then the card shows for the address, without the steps about techs'
);
update identity.businesses
   set address_street = '1 Main St', address_city = 'Austin', address_region = 'TX',
       address_postal_code = '78701', address_country = 'US'
 where id = pg_temp.id('a32');
select is(
  pg_temp.short(pg_temp.with_address('132', 'a32')),
  'job_types_and_split:true add_address:true create_job:true close_job:true | 4 true false',
  'Given the address is saved, then the step is done and the card is over'
);
select is(
  pg_temp.needed('132', 'a32'), pg_temp.want_alone(true, true, true, false),
  'Given an older app, then its answer has no address step'
);
select results_eq(
  $$select pg_temp.with_address('110', 'a11'), pg_temp.with_address('112', 'a12') ->> 'error'$$,
  $$values ('{"outcome": "not_found"}'::jsonb, '42501')$$,
  'Given someone of another business, or who lost `business.manage`, then the refusals are as before'
);
select results_eq(
  $$select f, array(select r from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
                     where has_function_privilege(r, f::regprocedure::oid, 'EXECUTE') order by r)
      from unnest(array['analytics.get_started_with_address(uuid)', 'identity.has_address(uuid)']) f order by f$$,
  $$values ('analytics.get_started_with_address(uuid)', array['jovi_api']),
           ('identity.has_address(uuid)', array[]::text[])$$,
  'Given the new functions, then only `jovi_api` may run the one that checks the caller'
);

select * from finish();
rollback;
