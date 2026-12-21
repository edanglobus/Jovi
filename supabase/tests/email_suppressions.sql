-- B125 acceptance "Database" and "Permissions": the per-business email suppression list.
-- Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
-- The API calls messaging.* as the role jovi_api (with the caller's claims for email_context);
-- the app reads as authenticated. Rows are read as the database owner. Every statement on the
-- new objects runs through pg_temp.answer or pg_temp.fails_with_state, so one red line does not
-- stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, as the database owner. Olive owns Key Pro (with an address), Ann is its tech (no
-- customer.view), Bob owns Bob Locks. Gone Locks is a removed business.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000125a0', '+15550012510', now()),
  ('00000000-0000-0000-0000-0000000125a1', '+15550012511', now()),
  ('00000000-0000-0000-0000-0000000125b0', '+15550012520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000125a0', '+15550012510', 'Olive'),
  ('00000000-0000-0000-0000-0000000125a1', '+15550012511', 'Ann'),
  ('00000000-0000-0000-0000-0000000125b0', '+15550012520', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent, address_street,
                                 address_unit, address_city, address_region, address_postal_code,
                                 address_country, deleted_at) values
  ('00000000-0000-0000-0000-00000001250a', 'Key Pro', 'America/Chicago', 40, '412 7th St',
   'Suite 2', 'Austin', 'TX', '78701', 'US', null),
  ('00000000-0000-0000-0000-00000001250b', 'Bob Locks', 'America/Chicago', 35, null, null, null,
   null, null, null, null),
  ('00000000-0000-0000-0000-00000001250c', 'Gone Locks', 'America/Chicago', 35, '1 Old Rd', null,
   'Austin', 'TX', '78702', 'US', now());
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000125ad', '00000000-0000-0000-0000-00000001250a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000125ae', '00000000-0000-0000-0000-00000001250a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000125bd', '00000000-0000-0000-0000-00000001250b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001250a'::uuid, '00000000-0000-0000-0000-0000000125ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001250b', '00000000-0000-0000-0000-0000000125bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001250a', '00000000-0000-0000-0000-0000000125ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001250a', '00000000-0000-0000-0000-0000000125a0', '00000000-0000-0000-0000-0000000125ad', null),
  ('00000000-0000-0000-0000-00000001250a', '00000000-0000-0000-0000-0000000125a1', '00000000-0000-0000-0000-0000000125ae', 40),
  ('00000000-0000-0000-0000-00000001250b', '00000000-0000-0000-0000-0000000125b0', '00000000-0000-0000-0000-0000000125bd', null);
-- Dana: a Key Pro customer with a saved email (B124) and no open job, to erase (B59).
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  ('00000000-0000-0000-0000-0000000125f1', '00000000-0000-0000-0000-00000001250a', '+15551251001',
   'Dana Ray', '2 Pine St, Austin', 0, 'dana@example.com');

grant usage on schema extensions to jovi_api, authenticated, anon;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute 'set local role jovi_api';
end
$$;

-- Runs as the app (Data API) for one person.
create function pg_temp.as_app(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function or table too).
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- The SQLSTATE a statement fails with, or null when it works.
create function pg_temp.fails_with_state(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- The list starts with Dana on Key Pro's list and Ella on Bob Locks's list (through the function
-- the API calls after the token checked out; no caller needed).
select pg_temp.as_api(null);
create temp table unsubscribed on commit drop as
  select pg_temp.answer($$select messaging.unsubscribe_email('00000000-0000-0000-0000-00000001250a', ' Dana@Example.COM ')$$) as key_pro,
         pg_temp.answer($$select messaging.unsubscribe_email('00000000-0000-0000-0000-00000001250b', 'ella@example.com')$$) as bob_locks,
         pg_temp.answer($$select messaging.unsubscribe_email('00000000-0000-0000-0000-00000001250c', 'dana@example.com')$$) as gone,
         pg_temp.answer($$select messaging.unsubscribe_target('00000000-0000-0000-0000-00000001250a')$$) as target_key_pro,
         pg_temp.answer($$select messaging.unsubscribe_target('00000000-0000-0000-0000-00000001250c')$$) as target_gone;
reset role;

-- Database

select is(
  pg_temp.answer($$select jsonb_build_object(
    'same', messaging.email_hash(' Dana@Example.COM ') = messaging.email_hash('dana@example.com'),
    'bytes', length(messaging.email_hash('dana@example.com')))$$),
  '{"same": true, "bytes": 32}'::jsonb,
  'Given messaging.email_hash, when it gets " Dana@Example.COM " and "dana@example.com", then both hashes are the same 32 bytes'
);

select is(
  pg_temp.answer($$select jsonb_build_object(
    'answer', (select key_pro from unsubscribed),
    'columns', (select jsonb_agg(column_name::text order by column_name)
                  from information_schema.columns
                 where table_schema = 'messaging' and table_name = 'email_suppressions'),
    'rows', (select jsonb_agg(jsonb_build_object(
                      'hash_is_sha256', s.email_hash = sha256(convert_to('dana@example.com', 'UTF8')),
                      'has_address', position('dana' in s::text) > 0))
               from messaging.email_suppressions s
              where s.business_id = '00000000-0000-0000-0000-00000001250a'))$$),
  '{"answer": {"outcome": "unsubscribed", "name": "Key Pro"},
    "columns": ["business_id", "created_at", "email_hash", "id"],
    "rows": [{"hash_is_sha256": true, "has_address": false}]}'::jsonb,
  'Given an unsubscribe, when the row is saved, then it holds the email hash and no address'
);

select pg_temp.as_api('00000000-0000-0000-0000-0000000125a0');
create temp table after_erase on commit drop as
  select pg_temp.answer($$select customers.erase('00000000-0000-0000-0000-00000001250a', '00000000-0000-0000-0000-0000000125f1')$$) ->> 'outcome' as erased,
         pg_temp.answer($$select messaging.email_context('00000000-0000-0000-0000-00000001250a', 'dana@example.com')$$) as context;
reset role;
select is(
  (select jsonb_build_object('erased', erased,
                             'suppressed', context -> 'suppressed',
                             'email_left', (select email from customers.customers
                                             where id = '00000000-0000-0000-0000-0000000125f1'))
     from after_erase),
  '{"erased": "erased", "suppressed": true, "email_left": null}'::jsonb,
  'Given a customer erased (B59) after an unsubscribe, when a review_request to that address is prepared, then it is still skipped with reason suppressed'
);

select is(
  pg_temp.answer($$select to_jsonb(personal) from audit.columns
                    where table_name = 'messaging.email_suppressions' and column_name = 'email_hash'$$),
  'true'::jsonb,
  'Given messaging.email_suppressions, when the audit column check runs, then email_hash is listed as personal'
);

select pg_temp.as_api('00000000-0000-0000-0000-0000000125a0');
create temp table api_changes on commit drop as
  select pg_temp.fails_with_state($$update messaging.email_suppressions set created_at = now()$$) as updated,
         pg_temp.fails_with_state($$delete from messaging.email_suppressions$$) as deleted;
reset role;
select pg_temp.as_app('00000000-0000-0000-0000-0000000125a0');
create temp table app_changes on commit drop as
  select pg_temp.fails_with_state($$update messaging.email_suppressions set created_at = now()$$) as updated,
         pg_temp.fails_with_state($$delete from messaging.email_suppressions$$) as deleted;
reset role;
set local role anon;
create temp table anon_changes on commit drop as
  select pg_temp.fails_with_state($$update messaging.email_suppressions set created_at = now()$$) as updated,
         pg_temp.fails_with_state($$delete from messaging.email_suppressions$$) as deleted;
reset role;
create temp table changes on commit drop as
  select 'anon' as who, updated, deleted from anon_changes
  union all select 'authenticated', updated, deleted from app_changes
  union all select 'jovi_api', updated, deleted from api_changes;
select is(
  (select jsonb_agg(jsonb_build_object('who', who, 'updated', updated, 'deleted', deleted) order by who)
     from changes),
  '[{"who": "anon", "updated": "42501", "deleted": "42501"},
    {"who": "authenticated", "updated": "42501", "deleted": "42501"},
    {"who": "jovi_api", "updated": "42501", "deleted": "42501"}]'::jsonb,
  'Given a row on the list, when anyone updates or deletes it, then it is refused'
);

select is(
  (select jsonb_build_object('gone', gone, 'target_key_pro', target_key_pro ->> 'name',
                             'target_gone', target_gone) from unsubscribed),
  '{"gone": {"outcome": "not_found"}, "target_key_pro": "Key Pro", "target_gone": {"outcome": "not_found"}}'::jsonb,
  'Given a removed business, when unsubscribe_email or unsubscribe_target runs, then it answers not_found and nothing is saved for it'
);

select pg_temp.as_api('00000000-0000-0000-0000-0000000125a0');
create temp table contexts on commit drop as
  select pg_temp.answer($$select messaging.email_context('00000000-0000-0000-0000-00000001250a', 'eve@example.com')$$) as key_pro,
         pg_temp.answer($$select messaging.email_context('00000000-0000-0000-0000-00000001250c', 'eve@example.com')$$) as gone;
reset role;
select is(
  (select jsonb_build_object('key_pro', key_pro, 'gone', gone) from contexts),
  '{"key_pro": {"outcome": "found", "name": "Key Pro", "suppressed": false, "logoId": null,
                "address": {"street": "412 7th St", "unit": "Suite 2", "city": "Austin",
                            "region": "TX", "postal_code": "78701", "country": "US"}},
    "gone": {"sqlstate": "42501"}}'::jsonb,
  'Given a member of a live business, when messaging.email_context runs for an address not on the list, then it answers found with the name, address and suppressed false; a removed business is refused like any business without customer.view (no probing ids)'
);

-- Permissions

select pg_temp.as_api('00000000-0000-0000-0000-0000000125b0');
create temp table cross_business on commit drop as
  select pg_temp.answer($$select messaging.email_context('00000000-0000-0000-0000-00000001250a', 'dana@example.com')$$) as answer;
reset role;
select is(
  (select answer from cross_business),
  '{"sqlstate": "42501"}'::jsonb,
  'Given a user of business B, when they call messaging.email_context for business A, then it is refused'
);

select pg_temp.as_api('00000000-0000-0000-0000-0000000125a1');
create temp table tech_context on commit drop as
  select pg_temp.answer($$select messaging.email_context('00000000-0000-0000-0000-00000001250a', 'dana@example.com')$$) as answer;
reset role;
select is(
  (select answer from tech_context),
  '{"sqlstate": "42501"}'::jsonb,
  'Given a tech of business A without customer.view, when they call messaging.email_context for A, then it is refused'
);

select pg_temp.as_app('00000000-0000-0000-0000-0000000125a0');
create temp table owner_reads on commit drop as
  select pg_temp.answer($$select coalesce(jsonb_agg(distinct business_id), '[]') from messaging.email_suppressions$$) as seen;
reset role;
select is(
  (select seen from owner_reads),
  '["00000000-0000-0000-0000-00000001250a"]'::jsonb,
  'Given an owner of business A (customer.view), when they read messaging.email_suppressions, then they see A''s rows only'
);

select pg_temp.as_app('00000000-0000-0000-0000-0000000125a1');
create temp table tech_reads on commit drop as
  select pg_temp.answer($$select to_jsonb(count(*)) from messaging.email_suppressions$$) as seen;
reset role;
select is(
  (select seen from tech_reads),
  '0'::jsonb,
  'Given a tech of business A without customer.view, when they read messaging.email_suppressions, then they see no rows'
);

select is(
  jsonb_build_object(
    'unsubscribe_email', pg_temp.runners('messaging.unsubscribe_email(uuid, text)'),
    'unsubscribe_target', pg_temp.runners('messaging.unsubscribe_target(uuid)'),
    'email_context', pg_temp.runners('messaging.email_context(uuid, text)'),
    'business_for_email', pg_temp.runners('identity.business_for_email(uuid)')),
  '{"unsubscribe_email": ["jovi_api"], "unsubscribe_target": ["jovi_api"],
    "email_context": ["jovi_api"], "business_for_email": []}'::jsonb,
  'Given the authenticated role, when it calls messaging.unsubscribe_email, messaging.unsubscribe_target, messaging.email_context or identity.business_for_email directly, then it is refused (jovi_api only; business_for_email to no one)'
);

select pg_temp.as_app('00000000-0000-0000-0000-0000000125a0');
create temp table direct_calls on commit drop as
  select pg_temp.fails_with_state($$select messaging.unsubscribe_email('00000000-0000-0000-0000-00000001250a', 'fay@example.com')$$) as unsubscribe_email,
         pg_temp.fails_with_state($$select identity.business_for_email('00000000-0000-0000-0000-00000001250a')$$) as business_for_email,
         pg_temp.fails_with_state($$insert into messaging.email_suppressions (business_id, email_hash)
                                    values ('00000000-0000-0000-0000-00000001250a', sha256('fay@example.com'::bytea))$$) as inserted;
reset role;
select is(
  (select array[unsubscribe_email, business_for_email] from direct_calls),
  array['42501', '42501'],
  'Given the authenticated role, when it calls messaging.unsubscribe_email or identity.business_for_email directly, then Postgres refuses it (42501)'
);

select is(
  (select inserted from direct_calls),
  '42501',
  'Given the authenticated role, when it inserts into messaging.email_suppressions directly, then it is refused'
);

select * from finish();
rollback;
