-- B209 acceptance: the distance cap counted per offer life in the database, and the offer's area
-- only while the offer is open. Spec: agent-os/specs/2026-12-15-2210-offer-place-hardening
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Every call goes through pg_temp helpers that catch errors, so each test fails on its own.
-- offer_point answers {outcome: found, point: {lat, lng} | null} | {outcome: not_found}
-- | {outcome: rate_limited}; dispatch.offer_measures holds one count per offer.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve are its techs;
-- Max is a boss whose role has every action but job.accept. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002090a0', '+15552090010', now()),
  ('00000000-0000-0000-0000-0000002090a1', '+15552090011', now()),
  ('00000000-0000-0000-0000-0000002090a3', '+15552090013', now()),
  ('00000000-0000-0000-0000-0000002090a4', '+15552090014', now()),
  ('00000000-0000-0000-0000-0000002090a7', '+15552090017', now()),
  ('00000000-0000-0000-0000-0000002090b0', '+15552090020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002090a0', '+15552090010', 'Olive'),
  ('00000000-0000-0000-0000-0000002090a1', '+15552090011', 'Ann'),
  ('00000000-0000-0000-0000-0000002090a3', '+15552090013', 'Dan'),
  ('00000000-0000-0000-0000-0000002090a4', '+15552090014', 'Eve'),
  ('00000000-0000-0000-0000-0000002090a7', '+15552090017', 'Max'),
  ('00000000-0000-0000-0000-0000002090b0', '+15552090020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000020900a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000020900b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002090ad', '00000000-0000-0000-0000-00000020900a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002090ae', '00000000-0000-0000-0000-00000020900a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002090af', '00000000-0000-0000-0000-00000020900a', 'boss', 'Boss'),
  ('00000000-0000-0000-0000-0000002090bd', '00000000-0000-0000-0000-00000020900b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000020900a'::uuid, '00000000-0000-0000-0000-0000002090ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000020900b', '00000000-0000-0000-0000-0000002090bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090af', key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090a0', '00000000-0000-0000-0000-0000002090ad', true),
  ('00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090a1', '00000000-0000-0000-0000-0000002090ae', true),
  ('00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090a3', '00000000-0000-0000-0000-0000002090ae', true),
  ('00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090a4', '00000000-0000-0000-0000-0000002090ae', true),
  ('00000000-0000-0000-0000-00000020900a', '00000000-0000-0000-0000-0000002090a7', '00000000-0000-0000-0000-0000002090af', true),
  ('00000000-0000-0000-0000-00000020900b', '00000000-0000-0000-0000-0000002090b0', '00000000-0000-0000-0000-0000002090bd', true);
-- An offer's distance is measured only while location is on (B802).
update identity.memberships set location_on = true;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000002090e1', '00000000-0000-0000-0000-00000020900a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000002090f1', '00000000-0000-0000-0000-00000020900a', '+15552090001', 'Carla', '412 7th Ave', 9);
-- Jobs c1-c9 are Carla's. c3 has no place; c2 is in Austin, the rest in Brooklyn.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000002090c' || n)::uuid, '00000000-0000-0000-0000-00000020900a',
         '00000000-0000-0000-0000-0000002090f1', '00000000-0000-0000-0000-0000002090e1',
         '412 7th Ave, Apt 3, Brooklyn, NY 11215, USA', '00000000-0000-0000-0000-0000002090a0'
    from generate_series(1, 9) n;

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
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
  return jsonb_build_object('error', sqlstate, 'message', sqlerrm);
end
$$;

create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002090c' || n)::uuid
$$;

create function pg_temp.raw_point(job uuid,
  business uuid default '00000000-0000-0000-0000-00000020900a') returns jsonb language sql as $$
  select pg_temp.try(format('select dispatch.offer_point(%L, %L)', business, job))
$$;

-- offer_point as the current caller: 'found lat lng', 'found no point', the outcome or the error.
create function pg_temp.point(job uuid,
  business uuid default '00000000-0000-0000-0000-00000020900a') returns text language plpgsql as $$
declare
  answer jsonb := pg_temp.raw_point(job, business);
begin
  if answer ? 'error' then return 'error ' || (answer ->> 'error'); end if;
  if answer ->> 'outcome' = 'found' then
    return 'found ' || coalesce((answer -> 'point' ->> 'lat') || ' ' || (answer -> 'point' ->> 'lng'), 'no point');
  end if;
  return coalesce(answer ->> 'outcome', 'error none');
end
$$;

-- The offer as the current caller: 'state:area' (area 'null' when null), or the outcome.
create function pg_temp.area(job uuid) returns text language plpgsql as $$
declare
  answer jsonb := pg_temp.try(format('select dispatch.offer_view(%L, %L)',
    '00000000-0000-0000-0000-00000020900a', job));
begin
  if answer ->> 'outcome' <> 'found' or answer ? 'error' then
    return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
  end if;
  return (answer -> 'offer' ->> 'state') || ':' || coalesce(answer -> 'offer' ->> 'area', 'null');
end
$$;

-- The count of a tech's offer for a job, read as the database owner: the hits, 'none', or the error.
create function pg_temp.hits(job uuid, tech uuid) returns text language plpgsql security definer as $$
declare
  answer text;
begin
  execute format($q$select m.hits::text from dispatch.offer_measures m
                      join dispatch.job_offers o on o.id = m.offer_id and o.business_id = m.business_id
                     where o.job_id = %L and o.tech_id = %L$q$, job, tech) into answer;
  return coalesce(answer, 'none');
exception when others then
  return 'error ' || sqlstate;
end
$$;

-- Whether the count row's sent_at is the offer's sent_at, read as the database owner.
create function pg_temp.same_sent_at(job uuid, tech uuid) returns text language plpgsql security definer as $$
declare
  answer text;
begin
  execute format($q$select (m.sent_at = o.sent_at)::text from dispatch.offer_measures m
                      join dispatch.job_offers o on o.id = m.offer_id
                     where o.job_id = %L and o.tech_id = %L$q$, job, tech) into answer;
  return coalesce(answer, 'none');
exception when others then
  return 'error ' || sqlstate;
end
$$;

-- Places saved by Olive. Offers: c1 to Ann, Dan (who declines) and Eve; c2-c8 to Ann; c4 and c8
-- also to Eve. Max gets an offer for c9 written as the owner (send_offers would refuse him).
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a0');
select jobs.save_place('00000000-0000-0000-0000-00000020900a', pg_temp.job(n),
  '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}'::jsonb)
  from generate_series(1, 9) n where n not in (2, 3);
select jobs.save_place('00000000-0000-0000-0000-00000020900a', pg_temp.job(2),
  '{"city": "Austin", "postal_code": "78701", "lat": 30.2672, "lng": -97.7431}'::jsonb);
select dispatch.send_offers('00000000-0000-0000-0000-00000020900a', pg_temp.job(1),
  array['00000000-0000-0000-0000-0000002090a1', '00000000-0000-0000-0000-0000002090a3',
        '00000000-0000-0000-0000-0000002090a4']::uuid[], null);
select dispatch.send_offers('00000000-0000-0000-0000-00000020900a', pg_temp.job(n),
  array['00000000-0000-0000-0000-0000002090a1']::uuid[], null)
  from generate_series(2, 8) n where n not in (4, 8);
select dispatch.send_offers('00000000-0000-0000-0000-00000020900a', pg_temp.job(n),
  array['00000000-0000-0000-0000-0000002090a1', '00000000-0000-0000-0000-0000002090a4']::uuid[], null)
  from generate_series(4, 8, 4) n;
reset role;
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000020900a', pg_temp.job(9), '00000000-0000-0000-0000-0000002090a7',
   '00000000-0000-0000-0000-0000002090a0');
-- Dan declines c1; Eve takes c4 (Ann's offer is taken); Ann accepts c5; c6 and c7 close as
-- canceled and handed back.
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a3');
select dispatch.decline_offer('00000000-0000-0000-0000-00000020900a', pg_temp.job(1));
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a4');
select dispatch.accept_offer('00000000-0000-0000-0000-00000020900a', pg_temp.job(4));
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select dispatch.accept_offer('00000000-0000-0000-0000-00000020900a', pg_temp.job(5));
reset role;
update dispatch.job_offers set answer = 'canceled', answered_at = now()
 where job_id = pg_temp.job(6) and tech_id = '00000000-0000-0000-0000-0000002090a1';
update dispatch.job_offers set answer = 'handed_back', answered_at = now()
 where job_id = pg_temp.job(7) and tech_id = '00000000-0000-0000-0000-0000002090a1';

-- Distance cap per offer life

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select set_config('test.ann_ten',
  (select string_agg(pg_temp.point(pg_temp.job(1)), ',') from generate_series(1, 10)), true);
select is(
  current_setting('test.ann_ten') || ' | ' || pg_temp.hits(pg_temp.job(1), '00000000-0000-0000-0000-0000002090a1'),
  rtrim(repeat('found 40.6635 -73.9826,', 10), ',') || ' | 10',
  'Given a tech''s open offer for a job with a place, when they ask for its point 10 times, then each answer is `found` with the point'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select set_config('test.ann_eleventh', pg_temp.raw_point(pg_temp.job(1))::text, true);
select is(
  current_setting('test.ann_eleventh') || ' | ' || pg_temp.hits(pg_temp.job(1), '00000000-0000-0000-0000-0000002090a1'),
  '{"outcome": "rate_limited"} | 10',
  'Given a tech who asked for the point of their open offer 10 times, when they ask again, then `dispatch.offer_point` answers `rate_limited` with no point'
);

-- Two hours later: the offer and its count move back in time together.
reset role;
do $$
begin
  update dispatch.job_offers set sent_at = sent_at - interval '2 hours'
   where job_id = pg_temp.job(1) and tech_id = '00000000-0000-0000-0000-0000002090a1';
  execute $q$update dispatch.offer_measures m set sent_at = o.sent_at
                from dispatch.job_offers o
               where o.id = m.offer_id and o.job_id = pg_temp.job(1)
                 and o.tech_id = '00000000-0000-0000-0000-0000002090a1'$q$;
exception when undefined_table then
  null;
end
$$;
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select is(
  pg_temp.point(pg_temp.job(1)),
  'rate_limited',
  'Given a tech who used all 10 on one offer, when they ask again at any later time (no hour window), then the answer is still `rate_limited`'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select set_config('test.other_job', pg_temp.point(pg_temp.job(2)), true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a4');
select set_config('test.other_tech', pg_temp.point(pg_temp.job(1)), true);
select is(
  current_setting('test.other_job') || ' ' || pg_temp.hits(pg_temp.job(2), '00000000-0000-0000-0000-0000002090a1')
    || ' | ' || current_setting('test.other_tech') || ' ' || pg_temp.hits(pg_temp.job(1), '00000000-0000-0000-0000-0000002090a4'),
  'found 30.2672 -97.7431 1 | found 40.6635 -73.9826 1',
  'Given a tech who used all 10 on one job, when they ask for another job''s point, or another tech asks for this job''s point, then the answer is `found` (each offer has its own count)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select set_config('test.no_place', pg_temp.point(pg_temp.job(3)), true);
select is(
  current_setting('test.no_place') || ' | ' || pg_temp.hits(pg_temp.job(3), '00000000-0000-0000-0000-0000002090a1'),
  'found no point | none',
  'Given a job with no place, when the tech asks for the point, then the answer is `found` with a null point and nothing is counted'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a3');
select set_config('test.closed_dan', pg_temp.point(pg_temp.job(1)), true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select set_config('test.closed_ann',
  (select string_agg(pg_temp.point(pg_temp.job(n)), ',' order by n) from generate_series(4, 7) n), true);
select is(
  current_setting('test.closed_dan') || ',' || current_setting('test.closed_ann') || ' | '
    || pg_temp.hits(pg_temp.job(1), '00000000-0000-0000-0000-0000002090a3') || ','
    || (select string_agg(pg_temp.hits(pg_temp.job(n), '00000000-0000-0000-0000-0000002090a1'), ',' order by n)
          from generate_series(4, 7) n),
  'not_found,not_found,not_found,not_found,not_found | none,none,none,none,none',
  'Given a closed offer (declined, taken, accepted, canceled or handed back), when the tech asks for the point, then the answer is `not_found` and nothing is counted'
);

-- c8: Ann measures 3 times, her offer is taken, then Olive sends it to her again.
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select pg_temp.point(pg_temp.job(8)) from generate_series(1, 3);
reset role;
update dispatch.job_offers set answer = 'taken', answered_at = now()
 where job_id = pg_temp.job(8) and tech_id = '00000000-0000-0000-0000-0000002090a1';
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a0');
select dispatch.send_offers('00000000-0000-0000-0000-00000020900a', pg_temp.job(8),
  array['00000000-0000-0000-0000-0000002090a1']::uuid[], null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select set_config('test.resent', pg_temp.point(pg_temp.job(8)), true);
select is(
  current_setting('test.resent') || ' | ' || pg_temp.hits(pg_temp.job(8), '00000000-0000-0000-0000-0000002090a1')
    || ' | ' || pg_temp.same_sent_at(pg_temp.job(8), '00000000-0000-0000-0000-0000002090a1'),
  'found 40.6635 -73.9826 | 1 | true',
  'Given an offer that was taken and is sent again (a new `sent_at`), when the tech asks for the point, then the count starts again from 1'
);

reset role;
select is(
  (select array_agg(a.attname::text order by a.attname) from pg_attribute a
    where a.attrelid = to_regclass('dispatch.offer_measures') and a.attnum > 0 and not a.attisdropped),
  array['business_id', 'hits', 'offer_id', 'sent_at'],
  'Given the count table, when its rows are read, then they hold only ids, the offer''s `sent_at` and the count (no point, no address)'
);

-- Area once closed

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a3');
select set_config('test.area_dan', pg_temp.area(pg_temp.job(1)), true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select is(
  current_setting('test.area_dan') || ' ' || pg_temp.area(pg_temp.job(4)) || ' '
    || pg_temp.area(pg_temp.job(6)) || ' ' || pg_temp.area(pg_temp.job(7)),
  'declined:null taken:null canceled:null handed_back:null',
  'Given a tech whose offer was declined, taken, canceled or handed back, when they get the offer, then `area` is null'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a1');
select is(
  pg_temp.area(pg_temp.job(5)),
  'accepted:null',
  'Given a tech who accepted the offer, when they get the offer, then `area` is null (the full job shows the address)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a4');
select is(
  pg_temp.area(pg_temp.job(1)),
  'open:Brooklyn',
  'Given an open offer for a job with a place, when the tech gets the offer, then `area` is still the city (B62 unchanged)'
);

-- Permissions

reset role;
select is(
  case when to_regclass('dispatch.offer_measures') is null then 'missing' else
    'rls ' || (select c.relrowsecurity::text from pg_class c where c.oid = to_regclass('dispatch.offer_measures'))
    || ' authenticated ' || has_table_privilege('authenticated', 'dispatch.offer_measures', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')::text
    || ' jovi_api ' || has_table_privilege('jovi_api', 'dispatch.offer_measures', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')::text
  end,
  'rls true authenticated false jovi_api false',
  'Given the grants, when checked, then `authenticated` and `jovi_api` cannot read or write `dispatch.offer_measures` (only `dispatch.offer_point` writes it)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090b0');
select set_config('test.other_business', pg_temp.point(pg_temp.job(2)), true);
select is(
  current_setting('test.other_business') || ' | '
    || pg_temp.hits(pg_temp.job(2), '00000000-0000-0000-0000-0000002090a1'),
  'error 42501 | 1',
  'Given business B''s tech, when they ask for business A''s offer point, then the call is refused (42501) and A''s count does not move'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002090a7');
select set_config('test.no_accept', pg_temp.point(pg_temp.job(9)), true);
select is(
  current_setting('test.no_accept') || ' | ' || pg_temp.hits(pg_temp.job(9), '00000000-0000-0000-0000-0000002090a7'),
  'error 42501 | none',
  'Given a role without `job.accept`, when it asks for the point, then the answer is 403 and nothing is counted'
);

select * from finish();
rollback;
