-- B208 acceptance: messaging.notify_offers answers the push words (job type, area, urgency).
-- Spec: agent-os/specs/2026-12-18-2232-offer-push-area
-- The API calls notify_offers as the role jovi_api, with the caller's token claims set.
-- words: {job_type, area, urgent}, area = city, else ZIP, else null; null when the job is gone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann and Dan are its techs.
-- Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002080a0', '+15550208010', now()),
  ('00000000-0000-0000-0000-0000002080a1', '+15550208011', now()),
  ('00000000-0000-0000-0000-0000002080a3', '+15550208013', now()),
  ('00000000-0000-0000-0000-0000002080b0', '+15550208020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002080a0', '+15550208010', 'Olive'),
  ('00000000-0000-0000-0000-0000002080a1', '+15550208011', 'Ann'),
  ('00000000-0000-0000-0000-0000002080a3', '+15550208013', 'Dan'),
  ('00000000-0000-0000-0000-0000002080b0', '+15550208020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000020800a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000020800b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002080ad', '00000000-0000-0000-0000-00000020800a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002080ae', '00000000-0000-0000-0000-00000020800a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002080bd', '00000000-0000-0000-0000-00000020800b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000020800a'::uuid, '00000000-0000-0000-0000-0000002080ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000020800b', '00000000-0000-0000-0000-0000002080bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000020800a', '00000000-0000-0000-0000-0000002080ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000020800a', '00000000-0000-0000-0000-0000002080a0', '00000000-0000-0000-0000-0000002080ad', true),
  ('00000000-0000-0000-0000-00000020800a', '00000000-0000-0000-0000-0000002080a1', '00000000-0000-0000-0000-0000002080ae', true),
  ('00000000-0000-0000-0000-00000020800a', '00000000-0000-0000-0000-0000002080a3', '00000000-0000-0000-0000-0000002080ae', true),
  ('00000000-0000-0000-0000-00000020800b', '00000000-0000-0000-0000-0000002080b0', '00000000-0000-0000-0000-0000002080bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000002080e1', '00000000-0000-0000-0000-00000020800a', 'lockout', 'Lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000002080e3', '00000000-0000-0000-0000-00000020800b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000002080f1', '00000000-0000-0000-0000-00000020800a', '+15552080001', 'Carla', '412 7th Ave', 3),
  ('00000000-0000-0000-0000-0000002080f3', '00000000-0000-0000-0000-00000020800b', '+15552080003', null, null, 1);
-- c1 urgent with a city, c2 with only a ZIP, c3 with no place; d1 is Bob Locks'.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, urgent, notes, created_by)
  select ('00000000-0000-0000-0000-0000002080c' || n)::uuid, '00000000-0000-0000-0000-00000020800a',
         '00000000-0000-0000-0000-0000002080f1', '00000000-0000-0000-0000-0000002080e1',
         '412 7th Ave, Apt 3, Brooklyn, NY 11215, USA', n = 1, 'Gate code 4321',
         '00000000-0000-0000-0000-0000002080a0'
    from generate_series(1, 3) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000002080d1', '00000000-0000-0000-0000-00000020800b', '00000000-0000-0000-0000-0000002080f3',
   '00000000-0000-0000-0000-0000002080e3', '9 Elm St', '00000000-0000-0000-0000-0000002080b0');
insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng) values
  ('00000000-0000-0000-0000-00000020800a', '00000000-0000-0000-0000-0000002080c1', 'Brooklyn', '11215', 40.6681, -73.9806),
  ('00000000-0000-0000-0000-00000020800a', '00000000-0000-0000-0000-0000002080c2', null, '11215', 40.6681, -73.9806);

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
create function pg_temp.notify(business uuid, job uuid) returns jsonb language sql as $$
  select pg_temp.try(format('select messaging.notify_offers(%L, %L)', business, job))
$$;
create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002080' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000020800a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000020800b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002080a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002080a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002080a3'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002080b0'::uuid $$;
-- Reads as the database owner, for checks while running as someone else.
create function pg_temp.offer_rows() returns bigint language sql security definer as $$
  select count(*) from messaging.notifications where category = 'job_offer'
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

select pg_temp.as_caller(pg_temp.olive());
select dispatch.send_offers(pg_temp.key_pro(), pg_temp.job('c' || n), array[pg_temp.ann(), pg_temp.dan()], null)
  from generate_series(1, 3) n;
insert into answers values ('city', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c1')));
insert into answers values ('zip', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c2')));
insert into answers values ('no_place', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c3')));
insert into answers values ('rows_before_again', to_jsonb(pg_temp.offer_rows()));
insert into answers values ('again', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c1')));
insert into answers values ('rows_after_again', to_jsonb(pg_temp.offer_rows()));
select pg_temp.as_caller(pg_temp.ann());
insert into answers values ('tech', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c1')));
select pg_temp.as_caller(pg_temp.bob());
insert into answers values ('bob_names_a', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c1')));
insert into answers values ('bob_names_b', pg_temp.notify(pg_temp.bob_locks(), pg_temp.job('c1')));
select pg_temp.as_owner();

-- Words

select is(
  (select answer -> 'words' from answers where name = 'city'),
  '{"job_type": "Lockout", "area": "Brooklyn", "urgent": true}'::jsonb,
  'Given an offer for a job with a place that has a city, when offers are notified, then `words` has the job type name, the city as `area` and `urgent`'
);

select is(
  (select answer -> 'words' from answers where name = 'zip'),
  '{"job_type": "Lockout", "area": "11215", "urgent": false}'::jsonb,
  'Given a place with no city, when offers are notified, then `area` is the ZIP'
);

select is(
  (select answer -> 'words' from answers where name = 'no_place'),
  '{"job_type": "Lockout", "area": null, "urgent": false}'::jsonb,
  'Given a job with no place, when offers are notified, then `area` is null'
);

select is(
  (select array_agg(distinct k order by k)
     from answers, jsonb_object_keys(case jsonb_typeof(answer -> 'words') when 'object' then answer -> 'words'
                                          else '{"missing": 1}'::jsonb end) k
    where name in ('city', 'zip', 'no_place')),
  array['area', 'job_type', 'urgent'],
  'Given any job, when offers are notified, then `words` has no street, unit, lat, lng, customer or notes (only job_type, area, urgent)'
);

select ok(
  (select bool_and(answer ? 'words'
                   and (answer -> 'words')::text !~* '7th Ave|Apt|40\.66|73\.98|Carla|Gate code|5552080001')
     from answers where name in ('city', 'zip', 'no_place')),
  'Given any job, when offers are notified, then `words` has no street, unit, lat, lng, customer or notes (no such values)'
);

select is(
  array[(select jsonb_array_length(answer -> 'notifications') from answers where name = 'again'),
        (select (answer #>> '{}')::int from answers where name = 'rows_after_again')
          - (select (answer #>> '{}')::int from answers where name = 'rows_before_again')],
  array[0, 0],
  'Given all techs notified already, when offers are notified again, then no new rows are saved and no push goes out (as today)'
);

-- Permissions

select is(
  (select answer from answers where name = 'tech'),
  '{"error": "42501"}'::jsonb,
  'Given a tech (no `job.assign`), when they call `messaging.notify_offers`, then it is refused and no words are answered (as today)'
);

select is(
  array[(select answer from answers where name = 'bob_names_a'),
        (select answer -> 'notifications' from answers where name = 'bob_names_b'),
        (select case when answer ? 'words' then answer -> 'words' else '"missing"'::jsonb end
           from answers where name = 'bob_names_b')],
  array['{"error": "42501"}'::jsonb, '[]'::jsonb, 'null'::jsonb],
  'Given business B''s owner, when they notify offers for business A''s job (naming business A: refused; naming business B: nothing saved), then `words` never carries business A''s job'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'messaging.notify_offers(uuid,uuid)'::regprocedure, 'EXECUTE')),
  array['jovi_api'],
  'Given the grants, when checked, then `messaging.notify_offers` is still run only by the API role'
);

select * from finish();
rollback;
