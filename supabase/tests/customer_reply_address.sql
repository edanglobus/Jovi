-- B722 acceptance "Whose address (database)" and "Permissions".
-- Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
-- The API reads messaging.reply_address as jovi_api with no caller, right before a customer email.
-- Every call goes through pg_temp helpers, so one red line does not stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.u(kind text, n text) returns uuid language sql immutable as $$
  select format('00000000-0000-0000-000%s-0000000722%s', kind, lpad(n, 2, '0'))::uuid
$$;

-- Fixtures, as the database owner. Person 1 to 9; auth.users holds the placeholder email, as for a
-- phone account. Person 8 and 9 have no login email.
insert into auth.users (id, phone, phone_confirmed_at, email)
select pg_temp.u('1', n::text), '1555000722' || n, now(),
       pg_temp.u('1', n::text) || '@login.invalid'
  from generate_series(1, 9) n;
insert into identity.users (id, phone, name)
select pg_temp.u('1', n::text), '+1555000722' || n, 'Person ' || n from generate_series(1, 9) n;
insert into identity.user_logins (user_id, email)
select pg_temp.u('1', n::text), 'p' || n || '.b722@example.com' from generate_series(1, 7) n;
insert into identity.businesses (id, name, time_zone)
select pg_temp.u('b', n), 'Shop ' || n, 'America/New_York'
  from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1', '2']) n;
insert into identity.roles (business_id, key, name)
select b.id, k.key, k.key
  from identity.businesses b, unnest(array['owner', 'technician']) k (key)
 where b.id in (select pg_temp.u('b', n) from unnest(array['a', 'b', 'c', 'd', 'e', 'f', '1', '2']) n)
    on conflict do nothing;

-- `days`: how long ago the person joined.
create function pg_temp.member(
  b text, person text, role text, days int, active boolean default true, removed boolean default false
) returns void language sql as $$
  insert into identity.memberships (business_id, user_id, role_id, active, created_at, deleted_at)
  select pg_temp.u('b', b), pg_temp.u('1', person), r.id, active,
         now() - make_interval(days => days), case when removed then now() end
    from identity.roles r where r.business_id = pg_temp.u('b', b) and r.key = role
$$;

-- A: one owner (person 1) and a tech who joined earlier. B: another business (person 2).
select pg_temp.member('a', '3', 'technician', 30), pg_temp.member('a', '1', 'owner', 10),
       pg_temp.member('b', '2', 'owner', 10);
-- C: two owners, the longest one written second.
select pg_temp.member('c', '1', 'owner', 5), pg_temp.member('c', '2', 'owner', 20);
-- D: the first owner has no login email.
select pg_temp.member('d', '8', 'owner', 20), pg_temp.member('d', '4', 'owner', 5);
-- E: turned off (1), removed (2), deleted (7), then person 4.
select pg_temp.member('e', '1', 'owner', 40, false), pg_temp.member('e', '2', 'owner', 30, true, true),
       pg_temp.member('e', '7', 'owner', 20), pg_temp.member('e', '4', 'owner', 10);
update identity.users set deleted_at = now() where id = pg_temp.u('1', '7');
-- F: no owner has a login email, a tech has one.
select pg_temp.member('f', '9', 'owner', 20), pg_temp.member('f', '3', 'technician', 30);
-- 1: the owner who changes their login email. 2: closed.
select pg_temp.member('1', '5', 'owner', 10), pg_temp.member('2', '6', 'owner', 10);
update identity.businesses set deleted_at = now() where id = pg_temp.u('b', '2');

grant usage on schema extensions to anon, authenticated, service_role, jovi_api;

-- The reply address as the API reads it: the email, 'null', or 'missing' while there is no function.
create function pg_temp.reply(b text) returns text language plpgsql as $$
declare
  found text;
begin
  perform set_config('request.jwt.claims', '', true);
  set local role jovi_api;
  execute 'select messaging.reply_address($1)' into found using pg_temp.u('b', b);
  reset role;
  return coalesce(found, 'null');
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- Calls a function as a role, with a signed-in person or none: 'ran', 'missing' or the SQLSTATE.
create function pg_temp.as_role(r text, person text, fn text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when person is null then ''
         else json_build_object('sub', pg_temp.u('1', person), 'role', 'authenticated')::text end,
    true);
  execute format('set local role %I', r);
  execute format('select %s(%L::uuid)', fn, pg_temp.u('b', 'a'));
  reset role;
  return 'ran';
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- Whose address ------------------------------------------------------------------------------------

select is(pg_temp.reply('a'), 'p1.b722@example.com',
  'Given a business with one owner, when the reply address is read, then it is the owner''s login email');
select is(pg_temp.reply('c'), 'p2.b722@example.com',
  'Given two owners, then it is the one longest in the business');
select is(pg_temp.reply('d'), 'p4.b722@example.com',
  'Given two owners and the first has no login email, then it is the second''s');
select is(pg_temp.reply('e'), 'p4.b722@example.com',
  'Given the first owner is turned off, removed or deleted, then it is the next owner''s');
select is(pg_temp.reply('f'), 'null',
  'Given no owner with a login email, then it is null, also when a tech has one and auth.users holds the placeholder');

create temp table before_change as select pg_temp.reply('1') as email;
update identity.user_logins set email = 'new.b722@example.com' where user_id = pg_temp.u('1', '5');
select is(
  array[(select email from before_change), pg_temp.reply('1')],
  array['p5.b722@example.com', 'new.b722@example.com'],
  'Given the owner changed their login email, then it is the new one');
select is(pg_temp.reply('2'), 'null', 'Given a closed business, then it is null');

-- Permissions --------------------------------------------------------------------------------------

select is(
  array[pg_temp.reply('a'), pg_temp.reply('b')],
  array['p1.b722@example.com', 'p2.b722@example.com'],
  'Given business A and business B, when A''s is read, then it is never B''s owner''s');
select is(
  array[pg_temp.as_role('jovi_api', '1', 'messaging.reply_address'),
        pg_temp.as_role('jovi_api', '3', 'messaging.reply_address')],
  array['42501', '42501'],
  'Given a signed-in owner or tech, when they run messaging.reply_address, then it is refused with 42501');
select is(
  array[pg_temp.as_role('anon', null, 'messaging.reply_address'),
        pg_temp.as_role('authenticated', null, 'messaging.reply_address'),
        pg_temp.as_role('service_role', null, 'messaging.reply_address')],
  array['42501', '42501', '42501'],
  'Given anon, authenticated or service_role, when they run it, then it is refused');
select is(pg_temp.as_role('jovi_api', null, 'messaging.reply_address'), 'ran',
  'Given jovi_api with no caller, when it runs it, then it may');
select is(
  array[pg_temp.as_role('anon', null, 'identity.owner_login_email'),
        pg_temp.as_role('authenticated', null, 'identity.owner_login_email'),
        pg_temp.as_role('service_role', null, 'identity.owner_login_email'),
        pg_temp.as_role('jovi_api', null, 'identity.owner_login_email')],
  array['42501', '42501', '42501', '42501'],
  'Given any of these roles or jovi_api, when they run identity.owner_login_email, then it is refused');

select * from finish();
rollback;
