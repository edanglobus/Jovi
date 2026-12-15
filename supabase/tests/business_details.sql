-- B113 acceptance: edit business details. Spec: agent-os/specs/2026-12-14-2350-business-details
-- The API calls identity.update_business(business, name, phone, clear_phone, time_zone) as the
-- role jovi_api, with the caller's token claims set. null name or time zone = keep it.
-- It answers jsonb: { outcome: 'updated', business: {...} }, or { outcome: 'not_found' },
-- or { outcome: 'unknown_time_zone' }.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Olive owns Key Pro and the removed Old Keys, Ann is
-- a Key Pro tech. Bob owns Bob Locks. Cal is in no business.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000113a0', '+15550011310', now()),
  ('00000000-0000-0000-0000-0000000113a1', '+15550011311', now()),
  ('00000000-0000-0000-0000-0000000113b0', '+15550011320', now()),
  ('00000000-0000-0000-0000-0000000113c0', '+15550011330', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000113a0', '+15550011310', 'Olive'),
  ('00000000-0000-0000-0000-0000000113a1', '+15550011311', 'Ann'),
  ('00000000-0000-0000-0000-0000000113b0', '+15550011320', 'Bob'),
  ('00000000-0000-0000-0000-0000000113c0', '+15550011330', 'Cal');
insert into identity.businesses (id, name, phone, time_zone, deleted_at) values
  ('00000000-0000-0000-0000-00000001130a', 'Key Pro', '+12145550100', 'America/New_York', null),
  ('00000000-0000-0000-0000-00000001130b', 'Bob Locks', '+12145550200', 'America/Chicago', null),
  ('00000000-0000-0000-0000-00000001130d', 'Old Keys', '+12145550300', 'America/Denver', now());
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000113ad', '00000000-0000-0000-0000-00000001130a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000113ae', '00000000-0000-0000-0000-00000001130a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000113bd', '00000000-0000-0000-0000-00000001130b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000113dd', '00000000-0000-0000-0000-00000001130d', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001130a'::uuid, '00000000-0000-0000-0000-0000000113ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001130b', '00000000-0000-0000-0000-0000000113bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001130d', '00000000-0000-0000-0000-0000000113dd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001130a', '00000000-0000-0000-0000-0000000113ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001130a', '00000000-0000-0000-0000-0000000113a0', '00000000-0000-0000-0000-0000000113ad', null),
  ('00000000-0000-0000-0000-00000001130a', '00000000-0000-0000-0000-0000000113a1', '00000000-0000-0000-0000-0000000113ae', 35),
  ('00000000-0000-0000-0000-00000001130b', '00000000-0000-0000-0000-0000000113b0', '00000000-0000-0000-0000-0000000113bd', null),
  ('00000000-0000-0000-0000-00000001130d', '00000000-0000-0000-0000-0000000113a0', '00000000-0000-0000-0000-0000000113dd', null);

-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api;

create temp table answers (label text primary key, answer text);
grant all on answers to jovi_api;

-- Calls update_business as the API for one caller and keeps the outcome, or the error code if it
-- raised. A missing function is kept as 'missing function', never counted as a refusal.
create function pg_temp.try_update(
  label text, person uuid, business uuid, new_name text, new_phone text, clear_phone boolean,
  new_time_zone text
) returns void language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute 'select identity.update_business($1, $2, $3, $4, $5)'
      into result using business, new_name, new_phone, clear_phone, new_time_zone;
    insert into answers values (label, coalesce(result ->> 'outcome', 'no outcome'));
  exception
    when undefined_function then insert into answers values (label, 'missing function');
    when others then insert into answers values (label, 'error ' || sqlstate);
  end;
  execute 'reset role';
end
$$;

create function pg_temp.details(business uuid) returns table (name text, phone text, time_zone text)
  language sql as $$
  select b.name, b.phone, b.time_zone from identity.businesses b where b.id = business
$$;

-- The function and who may run it

select has_function(
  'identity', 'update_business', array['uuid', 'text', 'text', 'boolean', 'text'],
  'Given the database, when the business details function is looked up, then identity.update_business(business, name, phone, clear_phone, time_zone) exists'
);

select is(
  (select prosecdef from pg_proc
    where oid = to_regprocedure('identity.update_business(uuid, text, text, boolean, text)')),
  true,
  'Given the database function, when it is looked up, then it is security definer'
);

select results_eq(
  $$select r, has_function_privilege(r, to_regprocedure('identity.update_business(uuid, text, text, boolean, text)'), 'execute')
      from unnest(array['jovi_api', 'authenticated', 'anon']) r$$,
  $$values ('jovi_api', true), ('authenticated', false), ('anon', false)$$,
  'Given the database function, when grants are read, then only jovi_api may execute it'
);

-- Owner changes

select pg_temp.try_update('owner name', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', 'Key Pro Locks', null, false, null);

select results_eq(
  $$select (select answer from answers where label = 'owner name'), d.* from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values ('updated', 'Key Pro Locks', '+12145550100', 'America/New_York')$$,
  'Given an owner, when they change the name, then the name changes and the phone and time zone stay'
);

select results_eq(
  $$select count(*)::int, min(actor_user_id::text), bool_and('name' = any(changed_columns)),
           bool_or('phone' = any(changed_columns) or 'time_zone' = any(changed_columns)),
           min(before ->> 'name'), min(after ->> 'name')
      from audit.log
     where business_id = '00000000-0000-0000-0000-00000001130a'
       and action = 'identity.businesses.update'$$,
  $$values (1, '00000000-0000-0000-0000-0000000113a0', true, false, 'changed', 'changed')$$,
  'Given an owner changed the name, when the audit log is read, then it has one update row by the owner naming the changed column, with the old and new name masked'
);

select pg_temp.try_update('owner clears phone', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, null, true, null);

select results_eq(
  $$select (select answer from answers where label = 'owner clears phone'), d.* from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values ('updated', 'Key Pro Locks', null::text, 'America/New_York')$$,
  'Given a business with a phone, when the owner sends phone null, then the phone is cleared'
);

select pg_temp.try_update('owner phone and zone', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, '+12145550106', false, 'America/Chicago');

select results_eq(
  $$select (select answer from answers where label = 'owner phone and zone'), d.* from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values ('updated', 'Key Pro Locks', '+12145550106', 'America/Chicago')$$,
  'Given an owner, when they change the phone and the time zone to "America/Chicago", then both are saved'
);

-- Errors

select pg_temp.try_update('unknown zone', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', 'Zone Test', null, false, 'america/chicago');

select results_eq(
  $$select (select answer from answers where label = 'unknown zone'), d.* from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values ('unknown_time_zone', 'Key Pro Locks', '+12145550106', 'America/Chicago')$$,
  'Given a time zone the runtime knows but the database does not, when sent, then the answer is unknown_time_zone and nothing changes'
);

select pg_temp.try_update('removed business', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130d', 'Back Again', null, false, null);

select results_eq(
  $$select (select answer from answers where label = 'removed business'), d.name from pg_temp.details('00000000-0000-0000-0000-00000001130d') d$$,
  $$values ('not_found', 'Old Keys')$$,
  'Given a removed (soft deleted) business, when its owner changes it, then the answer is not_found and nothing changes'
);

-- Permissions: the function checks can() itself, not only the API

select pg_temp.try_update('tech', '00000000-0000-0000-0000-0000000113a1',
  '00000000-0000-0000-0000-00000001130a', 'Ann Locks', null, true, 'America/Denver');

select results_eq(
  $$select (select answer from answers where label = 'tech') not in ('updated', 'missing function'), d.* from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values (true, 'Key Pro Locks', '+12145550106', 'America/Chicago')$$,
  'Given the database function, when a tech (no business.manage) calls it directly, then it refuses and nothing changes'
);

select pg_temp.try_update('other owner', '00000000-0000-0000-0000-0000000113b0',
  '00000000-0000-0000-0000-00000001130a', 'Bob Took It', null, true, null);

select results_eq(
  $$select (select answer from answers where label = 'other owner') not in ('updated', 'missing function'), d.* from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values (true, 'Key Pro Locks', '+12145550106', 'America/Chicago')$$,
  'Given the database function, when the owner of business B calls it for business A, then it refuses and A is unchanged'
);

select pg_temp.try_update('no business', '00000000-0000-0000-0000-0000000113c0',
  '00000000-0000-0000-0000-00000001130b', 'Cal Took It', null, false, null);

select results_eq(
  $$select (select answer from answers where label = 'no business') not in ('updated', 'missing function'), d.name from pg_temp.details('00000000-0000-0000-0000-00000001130b') d$$,
  $$values (true, 'Bob Locks')$$,
  'Given the database function, when a person in no business calls it directly, then it refuses and nothing changes'
);

select is(
  (select count(*)::int from audit.log
    where business_id in ('00000000-0000-0000-0000-00000001130a', '00000000-0000-0000-0000-00000001130b', '00000000-0000-0000-0000-00000001130d')
      and action = 'identity.businesses.update'
      and actor_user_id <> '00000000-0000-0000-0000-0000000113a0'),
  0,
  'Given refused calls, when the audit log is read, then it has no update row by the tech, the other owner or the person in no business'
);

-- Direct writes stay closed

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000113a0","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$update identity.businesses set name = 'Direct' where id = '00000000-0000-0000-0000-00000001130a'$$,
  '42501', null,
  'Given the authenticated role, when it tries to update identity.businesses directly, then it is refused'
);
reset role;

select * from finish();
rollback;
