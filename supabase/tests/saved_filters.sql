-- B153 acceptance: saved job filter sets, the caller's own records in one business.
-- Spec: agent-os/specs/2026-12-15-1025-search-extras
-- The API calls jobs.list_saved_filters(business) and jobs.save_filters(business, name, filters)
-- as the role jovi_api with the caller's token claims set. Both answer jsonb with an `outcome`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Olive owns Key Pro; Dani and Mike are its techs.
-- Bob owns Bob Locks; Olive is a tech there too.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000153a0', '+15550015310', now()),
  ('00000000-0000-0000-0000-0000000153a1', '+15550015311', now()),
  ('00000000-0000-0000-0000-0000000153a2', '+15550015312', now()),
  ('00000000-0000-0000-0000-0000000153b0', '+15550015320', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000153a0', '+15550015310', 'Olive'),
  ('00000000-0000-0000-0000-0000000153a1', '+15550015311', 'Dani'),
  ('00000000-0000-0000-0000-0000000153a2', '+15550015312', 'Mike'),
  ('00000000-0000-0000-0000-0000000153b0', '+15550015320', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000153a', 'Key Pro', 'America/Los_Angeles', 40),
  ('00000000-0000-0000-0000-00000000153b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000153ad', '00000000-0000-0000-0000-00000000153a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000153ae', '00000000-0000-0000-0000-00000000153a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000153bd', '00000000-0000-0000-0000-00000000153b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000153be', '00000000-0000-0000-0000-00000000153b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000153a'::uuid, '00000000-0000-0000-0000-0000000153ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000153b', '00000000-0000-0000-0000-0000000153bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000153a', '00000000-0000-0000-0000-0000000153ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000153b', '00000000-0000-0000-0000-0000000153be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000153a', '00000000-0000-0000-0000-0000000153a0', '00000000-0000-0000-0000-0000000153ad', null),
  ('00000000-0000-0000-0000-00000000153a', '00000000-0000-0000-0000-0000000153a1', '00000000-0000-0000-0000-0000000153ae', null),
  ('00000000-0000-0000-0000-00000000153a', '00000000-0000-0000-0000-0000000153a2', '00000000-0000-0000-0000-0000000153ae', null),
  ('00000000-0000-0000-0000-00000000153b', '00000000-0000-0000-0000-0000000153b0', '00000000-0000-0000-0000-0000000153bd', null),
  ('00000000-0000-0000-0000-00000000153b', '00000000-0000-0000-0000-0000000153a0', '00000000-0000-0000-0000-0000000153be', null);

grant usage on schema extensions to jovi_api, authenticated;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000153a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000153b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000153a0'::uuid $$;
create function pg_temp.dani() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000153a1'::uuid $$;
create function pg_temp.mike() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000153a2'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000153b0'::uuid $$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;
create function pg_temp.answer(answer_name text) returns jsonb language sql as $$
  select answer from answers where name = answer_name
$$;
-- The names in a list answer, in the order given.
create function pg_temp.names(answer_name text) returns text[] language sql as $$
  select coalesce(array_agg(f ->> 'name' order by n), '{}')
    from answers, jsonb_array_elements(answer -> 'saved_filters') with ordinality as s(f, n)
   where name = answer_name
$$;
-- Reads as the database owner, for checks while running as someone else.
create function pg_temp.live_sets(person uuid, business uuid) returns bigint language sql as $$
  select count(*) from jobs.saved_filters
   where user_id = person and business_id = business and deleted_at is null
$$;

-- Save and list

select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('first', jobs.save_filters(pg_temp.key_pro(), 'Dani · cash',
  jsonb_build_object('techIds', jsonb_build_array(pg_temp.dani()), 'paymentMethods', '["cash"]'::jsonb)));
insert into answers values ('first_list', jobs.list_saved_filters(pg_temp.key_pro()));
select pg_temp.as_owner();

select is(
  array[pg_temp.answer('first') ->> 'outcome', pg_temp.answer('first') -> 'saved_filter' ->> 'name',
        pg_temp.answer('first') -> 'saved_filter' ->> 'business_id',
        pg_temp.answer('first') -> 'saved_filter' -> 'filters' ->> 'paymentMethods',
        pg_temp.answer('first_list') ->> 'outcome',
        pg_temp.answer('first_list') -> 'saved_filters' -> 0 ->> 'id'],
  array['ok', 'Dani · cash', pg_temp.key_pro()::text, '["cash"]', 'ok',
        pg_temp.answer('first') -> 'saved_filter' ->> 'id'],
  'Given a member with no saved sets, when they save "Dani · cash" with a tech and cash, then they get 200 with the set, and listing answers it'
);

select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('replaced', jobs.save_filters(pg_temp.key_pro(), 'dani · CASH',
  '{"paymentMethods": ["card"], "date": "this_month"}'::jsonb));
select pg_temp.as_owner();

select is(
  array[pg_temp.answer('replaced') -> 'saved_filter' ->> 'id',
        pg_temp.answer('replaced') -> 'saved_filter' -> 'filters' ->> 'date',
        ((pg_temp.answer('replaced') -> 'saved_filter' ->> 'updated_at')::timestamptz
          >= (pg_temp.answer('first') -> 'saved_filter' ->> 'updated_at')::timestamptz)::text,
        pg_temp.live_sets(pg_temp.olive(), pg_temp.key_pro())::text],
  array[pg_temp.answer('first') -> 'saved_filter' ->> 'id', 'this_month', 'true', '1'],
  'Given a saved set "Dani · cash", when the same person saves "dani · CASH" with other filters, then the one set is replaced (same id, new filters and updatedAt), not added'
);

select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('again', jobs.save_filters(pg_temp.key_pro(), 'dani · CASH',
  '{"paymentMethods": ["card"], "date": "this_month"}'::jsonb));
select pg_temp.as_owner();

select is(
  array[pg_temp.answer('again') -> 'saved_filter' ->> 'id', pg_temp.answer('again') -> 'saved_filter' ->> 'filters',
        pg_temp.live_sets(pg_temp.olive(), pg_temp.key_pro())::text],
  array[pg_temp.answer('replaced') -> 'saved_filter' ->> 'id',
        pg_temp.answer('replaced') -> 'saved_filter' ->> 'filters', '1'],
  'Given a saved set, when the same save is sent again, then the answer is the same set'
);

-- Each save is its own call (own transaction in the API); here clock_timestamp() must still
-- order them, so the updates are spread with set updated_at by the owner.
select pg_temp.as_caller(pg_temp.olive());
select jobs.save_filters(pg_temp.key_pro(), 'Done', '{"statuses": ["done"]}'::jsonb);
select jobs.save_filters(pg_temp.key_pro(), 'This week', '{"date": "this_week"}'::jsonb);
select pg_temp.as_owner();
update jobs.saved_filters set updated_at = now() - interval '3 minutes'
 where user_id = pg_temp.olive() and name = 'This week';
update jobs.saved_filters set updated_at = now() - interval '2 minutes'
 where user_id = pg_temp.olive() and name = 'Done';
update jobs.saved_filters set updated_at = now() - interval '1 minute'
 where user_id = pg_temp.olive() and lower(name) = 'dani · cash';
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('three', jobs.list_saved_filters(pg_temp.key_pro()));
select pg_temp.as_owner();

select is(
  pg_temp.names('three'), array['dani · CASH', 'Done', 'This week'],
  'Given three saved sets, when they are listed, then the last changed comes first'
);

select is(
  (select f -> 'filters' from jsonb_array_elements(pg_temp.answer('three') -> 'saved_filters') f
    where f ->> 'name' = 'This week'),
  '{"date": "this_week"}'::jsonb,
  'Given a saved "this_week" set, when it is listed, then the date stays "this_week" (no fixed dates are stored)'
);

-- The cap: 20 per person and business

select pg_temp.as_caller(pg_temp.olive());
select jobs.save_filters(pg_temp.key_pro(), 'Set ' || n, '{"statuses": ["open"]}'::jsonb)
  from generate_series(4, 20) n;
insert into answers values ('twenty_first', jobs.save_filters(pg_temp.key_pro(), 'Set 21', '{"statuses": ["open"]}'::jsonb));
insert into answers values ('old_name', jobs.save_filters(pg_temp.key_pro(), 'SET 7', '{"statuses": ["done"]}'::jsonb));
select pg_temp.as_owner();

select is(
  array[pg_temp.answer('twenty_first') ->> 'outcome', pg_temp.live_sets(pg_temp.olive(), pg_temp.key_pro())::text,
        (select count(*) from jobs.saved_filters where name = 'Set 21')::text,
        pg_temp.answer('old_name') ->> 'outcome',
        pg_temp.answer('old_name') -> 'saved_filter' -> 'filters' ->> 'statuses'],
  array['too_many', '20', '0', 'ok', '["done"]'],
  'Given 20 saved sets, when a 21st new name is saved, then too_many_saved_filters and nothing is saved; saving one of the 20 names again still works'
);

select ok(
  exists (select 1 from pg_indexes
           where schemaname = 'jobs' and tablename = 'saved_filters'
             and indexdef ilike '%unique%' and indexdef ilike '%lower(name)%'
             and indexdef ilike '%deleted_at is null%'),
  'Given the table, when its indexes are read, then one live name per person and business is unique, any case'
);

-- Permissions

select pg_temp.as_caller(pg_temp.bob());
insert into answers values ('bob_list', jobs.list_saved_filters(pg_temp.key_pro()));
insert into answers values ('bob_save', jobs.save_filters(pg_temp.key_pro(), 'Mine', '{"statuses": ["done"]}'::jsonb));
select pg_temp.as_owner();

select is(
  array[pg_temp.answer('bob_list'), pg_temp.answer('bob_save'),
        to_jsonb(pg_temp.live_sets(pg_temp.bob(), pg_temp.key_pro()))],
  array['{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}', '0'],
  'Given a user of business A, when they list or save with businessId of business B, then not_found and nothing is saved'
);

select pg_temp.as_caller(pg_temp.dani());
insert into answers values ('dani_save', jobs.save_filters(pg_temp.key_pro(), 'My cash', '{"paymentMethods": ["cash"]}'::jsonb));
insert into answers values ('dani_list', jobs.list_saved_filters(pg_temp.key_pro()));
select pg_temp.as_owner();

select is(
  array[pg_temp.answer('dani_save') ->> 'outcome', pg_temp.names('dani_list')::text],
  array['ok', '{"My cash"}'],
  'Given a tech, when they save a set, then it works (every member may save)'
);

select is(
  pg_temp.names('three') && pg_temp.names('dani_list'), false,
  'Given two members of one business with saved sets, when each lists, then each gets only their own sets'
);

select pg_temp.as_caller(pg_temp.olive());
select jobs.save_filters(pg_temp.bob_locks(), 'In Bob Locks', '{"statuses": ["done"]}'::jsonb);
insert into answers values ('olive_a', jobs.list_saved_filters(pg_temp.key_pro()));
insert into answers values ('olive_b', jobs.list_saved_filters(pg_temp.bob_locks()));
select pg_temp.as_owner();

select is(
  array[(select count(*) from jsonb_array_elements(pg_temp.answer('olive_a') -> 'saved_filters') f
          where f ->> 'business_id' <> pg_temp.key_pro()::text)::int,
        jsonb_array_length(pg_temp.answer('olive_a') -> 'saved_filters'),
        jsonb_array_length(pg_temp.answer('olive_b') -> 'saved_filters')],
  array[0, 20, 1],
  'Given a person with sets in businesses A and B, when they list A, then only A''s sets come back'
);

update identity.memberships set active = false
 where business_id = pg_temp.key_pro() and user_id = pg_temp.dani();
select pg_temp.as_caller(pg_temp.dani());
insert into answers values ('off_list', jobs.list_saved_filters(pg_temp.key_pro()));
insert into answers values ('off_save', jobs.save_filters(pg_temp.key_pro(), 'Late', '{"statuses": ["done"]}'::jsonb));
select pg_temp.as_owner();
update identity.memberships set active = true
 where business_id = pg_temp.key_pro() and user_id = pg_temp.dani();

select is(
  array[pg_temp.answer('off_list'), pg_temp.answer('off_save'),
        to_jsonb(pg_temp.live_sets(pg_temp.dani(), pg_temp.key_pro()))],
  array['{"outcome": "not_found"}'::jsonb, '{"outcome": "not_found"}', '1'],
  'Given a person disabled in a business, when they list or save there, then not_found and nothing is saved'
);

-- Row security on the table itself (the Data API path)

select pg_temp.as_user(pg_temp.mike());
create temp table mike_sees as
  select count(*) filter (where user_id = pg_temp.olive()) as olives, count(*) as all_rows
    from jobs.saved_filters;
select pg_temp.as_owner();

select is(
  (select array[olives, all_rows] from mike_sees), array[0::bigint, 0::bigint],
  'Given the database as another person of the same business, when they read jobs.saved_filters, then they see none of the first person''s rows'
);

select pg_temp.as_user(pg_temp.dani());
create temp table dani_sees as
  select array_agg(name order by name) as names from jobs.saved_filters;
select pg_temp.as_owner();

select is(
  (select names from dani_sees), array['My cash'],
  'Given a person, when they read jobs.saved_filters, then they see their own rows'
);

select * from finish();
rollback;
