-- B113 acceptance: edit business details. Spec: agent-os/specs/2026-12-14-2350-business-details
-- The API calls identity.update_business(business, name, phone, clear_phone, time_zone, address,
-- clear_address, google_place, clear_google_place (B295)) as the role jovi_api, with the caller's token claims set. null = keep it.
-- It answers jsonb: { outcome: 'updated', business: {...} }, or { outcome: 'not_found' },
-- 'unknown_time_zone', 'invalid_name' or 'invalid_address'. identity.business_details(business)
-- answers { outcome: 'found', business } or 'not_found'. Address lines: issue #171.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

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
  new_time_zone text, new_address jsonb default null, clear_address boolean default false
) returns void language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute 'select identity.update_business($1, $2, $3, $4, $5, $6, $7, null, false, null)'
      into result using business, new_name, new_phone, clear_phone, new_time_zone, new_address,
        clear_address;
    insert into answers values (label, coalesce(result ->> 'outcome', 'no outcome'));
  exception
    when undefined_function then insert into answers values (label, 'missing function');
    when others then insert into answers values (label, 'error ' || sqlstate);
  end;
  execute 'reset role';
end
$$;

-- Same for the read function: keeps the answer (outcome and business) or the error code.
create function pg_temp.try_details(label text, person uuid, business uuid) returns void
  language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute 'select identity.business_details($1)' into result using business;
    insert into answers values (label, result::text);
  exception
    when undefined_function then insert into answers values (label, 'missing function');
    when others then insert into answers values (label, 'error ' || sqlstate);
  end;
  execute 'reset role';
end
$$;

create function pg_temp.address(business uuid) returns table (
  street text, unit text, city text, region text, postal_code text, country text
) language sql as $$
  select b.address_street, b.address_unit, b.address_city, b.address_region,
         b.address_postal_code, b.address_country
    from identity.businesses b where b.id = business
$$;

create function pg_temp.details(business uuid) returns table (name text, phone text, time_zone text)
  language sql as $$
  select b.name, b.phone, b.time_zone from identity.businesses b where b.id = business
$$;

-- The function and who may run it

select has_function(
  'identity', 'update_business',
  array['uuid', 'text', 'text', 'boolean', 'text', 'jsonb', 'boolean', 'jsonb', 'boolean', 'smallint', 'boolean', 'integer', 'boolean', 'boolean'],
  'Given the database, when the business details function is looked up, then identity.update_business(business, name, phone, clear_phone, time_zone, address, clear_address, google_place, clear_google_place, settle_up_weekday, works_alone, tax_basis_points, clear_tax_basis_points, tech_shares_tax) exists'
);

-- B295 replaced the 7-argument one (google review link).
-- B195 replaced the 9-argument one (settle-up day).
-- B537 replaced the 10-argument one (works alone).
select hasnt_function(
  'identity', 'update_business',
  array['uuid', 'text', 'text', 'boolean', 'text', 'jsonb', 'boolean', 'jsonb', 'boolean', 'smallint'],
  'Given the database, when functions are listed, then the old update_business without works alone is gone'
);

select hasnt_function(
  'identity', 'update_business',
  array['uuid', 'text', 'text', 'boolean', 'text', 'jsonb', 'boolean', 'jsonb', 'boolean'],
  'Given the database, when functions are listed, then the old update_business without the settle-up day is gone'
);

select hasnt_function(
  'identity', 'update_business', array['uuid', 'text', 'text', 'boolean', 'text', 'jsonb', 'boolean'],
  'Given the database, when functions are listed, then the old update_business without the Google place is gone'
);

select hasnt_function(
  'identity', 'update_business', array['uuid', 'text', 'text', 'boolean', 'text'],
  'Given the database, when functions are listed, then the old update_business without the address is gone'
);

select results_eq(
  $$select prosecdef from pg_proc
     where oid in (to_regprocedure('identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean, boolean)'),
                   to_regprocedure('identity.business_details(uuid)'))$$,
  $$values (true), (true)$$,
  'Given the database functions, when they are looked up, then both are security definer'
);

select results_eq(
  $$select r, has_function_privilege(r, to_regprocedure('identity.update_business(uuid, text, text, boolean, text, jsonb, boolean, jsonb, boolean, smallint, boolean, integer, boolean, boolean)'), 'execute')
      from unnest(array['jovi_api', 'authenticated', 'anon']) r$$,
  $$values ('jovi_api', true), ('authenticated', false), ('anon', false)$$,
  'Given the database function, when grants are read, then only jovi_api may execute it'
);

select results_eq(
  $$select r, has_function_privilege(r, to_regprocedure('identity.business_details(uuid)'), 'execute')
      from unnest(array['jovi_api', 'authenticated', 'anon', 'public']) r$$,
  $$values ('jovi_api', true), ('authenticated', false), ('anon', false), ('public', false)$$,
  'Given the read function, when grants are read, then only jovi_api may run it'
);

-- Owner reads

select pg_temp.try_details('owner reads', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a');

select is(
  (select answer::jsonb from answers where label = 'owner reads'),
  jsonb_build_object('outcome', 'found', 'business', jsonb_build_object(
    'id', '00000000-0000-0000-0000-00000001130a', 'name', 'Key Pro', 'phone', '+12145550100',
    'address', null, 'time_zone', 'America/New_York', 'google_place', null,
    'settle_up_weekday', 5, 'trade', null, 'works_alone', null, 'tax_basis_points', null,
    'tech_shares_tax', false)),
  'Given a business with no address, when the owner gets its details, then address is null'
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

-- Address in parts (issue #171)

select pg_temp.try_update('owner address', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, null, false, null,
  '{"street": " 100 Main St ", "unit": "Suite 4", "city": "Dallas", "region": "TX", "postal_code": "75201", "country": "US"}');

select results_eq(
  $$select (select answer from answers where label = 'owner address'), a.* from pg_temp.address('00000000-0000-0000-0000-00000001130a') a$$,
  $$values ('updated', '100 Main St', 'Suite 4', 'Dallas', 'TX', '75201', 'US')$$,
  'Given an owner, when they send an address in parts (street, unit, city, state, ZIP, country), then it is saved in those parts'
);

select pg_temp.try_details('owner reads address', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a');

select is(
  (select answer::jsonb -> 'business' -> 'address' from answers where label = 'owner reads address'),
  '{"street": "100 Main St", "unit": "Suite 4", "city": "Dallas", "region": "TX", "postal_code": "75201", "country": "US"}'::jsonb,
  'Given a business with an address, when the owner reads its details, then the address comes back in the same parts'
);

select results_eq(
  $$select count(*)::int, bool_and(changed_columns @> array['address_street', 'address_unit', 'address_city', 'address_region', 'address_postal_code', 'address_country']),
           min(after ->> 'address_street'), min(after ->> 'address_city'), bool_and(after::text not like '%Main St%')
      from audit.log
     where business_id = '00000000-0000-0000-0000-00000001130a'
       and action = 'identity.businesses.update'
       and 'address_street' = any(changed_columns)$$,
  $$values (1, true, 'changed', 'changed', true)$$,
  'Given an owner changed the address, when the audit log is read, then the address columns are named and their values masked'
);

select pg_temp.try_update('address blank unit', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, null, false, null,
  '{"street": "200 Elm St", "unit": "  ", "city": "Dallas", "region": "TX", "postal_code": "75202", "country": "US"}');

select results_eq(
  $$select (select answer from answers where label = 'address blank unit'), a.street, a.unit from pg_temp.address('00000000-0000-0000-0000-00000001130a') a$$,
  $$values ('updated', '200 Elm St', null::text)$$,
  'Given an address without a unit, when the owner sends it, then unit is null'
);

select pg_temp.try_update('address missing city', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', 'Half Address', null, false, null,
  '{"street": "300 Oak St", "city": " ", "region": "TX", "postal_code": "75203", "country": "US"}');
select pg_temp.try_update('address long zip', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, null, false, null,
  jsonb_build_object('street', '300 Oak St', 'city', 'Dallas', 'region', 'TX',
    'postal_code', repeat('9', 21), 'country', 'US'));
select pg_temp.try_update('address bad country', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, null, false, null,
  '{"street": "300 Oak St", "city": "Dallas", "region": "TX", "postal_code": "75203", "country": "USA"}');

select results_eq(
  $$select (select array_agg(answer order by label) from answers where label like 'address % %' and label <> 'address blank unit'),
           a.street, d.name
      from pg_temp.address('00000000-0000-0000-0000-00000001130a') a, pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values (array['invalid_address', 'invalid_address', 'invalid_address'], '200 Elm St', 'Key Pro Locks')$$,
  'Given the database function, when it gets an address missing a part or with a part too long, then it answers invalid_address and nothing changes'
);

select pg_temp.try_update('owner clears address', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', null, null, false, null, null, true);

select results_eq(
  $$select (select answer from answers where label = 'owner clears address'), a.* from pg_temp.address('00000000-0000-0000-0000-00000001130a') a$$,
  $$values ('updated', null::text, null::text, null::text, null::text, null::text, null::text)$$,
  'Given a business with an address, when the owner sends address null, then the address is cleared'
);

select throws_ok(
  $$update identity.businesses set address_street = '1 Lone St' where id = '00000000-0000-0000-0000-00000001130b'$$,
  '23514', null,
  'Given the table, when only some address parts are set, then the check refuses it'
);

-- Errors

select pg_temp.try_update('name blank', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', '   ', null, false, null);
select pg_temp.try_update('name long', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130a', repeat('x', 81), null, false, null);

select results_eq(
  $$select (select array_agg(answer order by label) from answers where label in ('name blank', 'name long')), d.name
      from pg_temp.details('00000000-0000-0000-0000-00000001130a') d$$,
  $$values (array['invalid_name', 'invalid_name'], 'Key Pro Locks')$$,
  'Given the database function, when it gets a name that is blank after trimming or over 80 characters, then it answers invalid_name and nothing changes'
);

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

select pg_temp.try_details('tech reads', '00000000-0000-0000-0000-0000000113a1',
  '00000000-0000-0000-0000-00000001130a');
select pg_temp.try_details('other owner reads', '00000000-0000-0000-0000-0000000113b0',
  '00000000-0000-0000-0000-00000001130a');
select pg_temp.try_details('no business reads', '00000000-0000-0000-0000-0000000113c0',
  '00000000-0000-0000-0000-00000001130b');

select results_eq(
  $$select label, answer from answers where label like '% reads' and label not like 'owner%' order by label$$,
  $$values ('no business reads', 'error 42501'), ('other owner reads', 'error 42501'), ('tech reads', 'error 42501')$$,
  'Given the read function, when a tech, the owner of another business or a person with no business calls it directly, then it refuses with 42501'
);

select pg_temp.try_details('owner reads removed', '00000000-0000-0000-0000-0000000113a0',
  '00000000-0000-0000-0000-00000001130d');

select is(
  (select answer::jsonb from answers where label = 'owner reads removed'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a removed (soft deleted) business, when its owner reads it, then the answer is not_found'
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
