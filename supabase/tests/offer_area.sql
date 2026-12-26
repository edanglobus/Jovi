-- B62 acceptance: the offer's general area (city, else ZIP) and the job's point for distance.
-- Spec: agent-os/specs/2026-12-15-1140-offer-area
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Every call goes through pg_temp helpers that catch errors, so each test fails on its own.
-- save_place answers {outcome: saved | not_found}; offer_point answers
-- {outcome: found, point: {lat, lng} | null} | {outcome: not_found}.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve are its techs;
-- Max is a boss whose role has every action but job.accept. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000001620a0', '+15550162010', now()),
  ('00000000-0000-0000-0000-0000001620a1', '+15550162011', now()),
  ('00000000-0000-0000-0000-0000001620a3', '+15550162013', now()),
  ('00000000-0000-0000-0000-0000001620a4', '+15550162014', now()),
  ('00000000-0000-0000-0000-0000001620a7', '+15550162017', now()),
  ('00000000-0000-0000-0000-0000001620b0', '+15550162020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000001620a0', '+15550162010', 'Olive'),
  ('00000000-0000-0000-0000-0000001620a1', '+15550162011', 'Ann'),
  ('00000000-0000-0000-0000-0000001620a3', '+15550162013', 'Dan'),
  ('00000000-0000-0000-0000-0000001620a4', '+15550162014', 'Eve'),
  ('00000000-0000-0000-0000-0000001620a7', '+15550162017', 'Max'),
  ('00000000-0000-0000-0000-0000001620b0', '+15550162020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000016200a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000016200b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000001620ad', '00000000-0000-0000-0000-00000016200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000001620ae', '00000000-0000-0000-0000-00000016200a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000001620af', '00000000-0000-0000-0000-00000016200a', 'boss', 'Boss'),
  ('00000000-0000-0000-0000-0000001620bd', '00000000-0000-0000-0000-00000016200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000016200a'::uuid, '00000000-0000-0000-0000-0000001620ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000016200b', '00000000-0000-0000-0000-0000001620bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620af', key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620a0', '00000000-0000-0000-0000-0000001620ad', true),
  ('00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620a1', '00000000-0000-0000-0000-0000001620ae', true),
  ('00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620a3', '00000000-0000-0000-0000-0000001620ae', true),
  ('00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620a4', '00000000-0000-0000-0000-0000001620ae', true),
  ('00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620a7', '00000000-0000-0000-0000-0000001620af', true),
  ('00000000-0000-0000-0000-00000016200b', '00000000-0000-0000-0000-0000001620b0', '00000000-0000-0000-0000-0000001620bd', true);
-- An offer's distance is measured only while location is on (B802).
update identity.memberships set location_on = true;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000001620e1', '00000000-0000-0000-0000-00000016200a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000001620e3', '00000000-0000-0000-0000-00000016200b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000001620f1', '00000000-0000-0000-0000-00000016200a', '+15551620001', 'Carla', '412 7th Ave', 6),
  ('00000000-0000-0000-0000-0000001620f2', '00000000-0000-0000-0000-00000016200a', '+15551620002', 'Erin', '9 Oak Ave', 2),
  ('00000000-0000-0000-0000-0000001620f3', '00000000-0000-0000-0000-00000016200b', '+15551620003', null, null, 1);
-- Jobs c1-c6 are Carla's, c7 and c8 Erin's (canceled, so she can be erased), d1 is Bob Locks'.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000001620c' || n)::uuid, '00000000-0000-0000-0000-00000016200a',
         '00000000-0000-0000-0000-0000001620f1', '00000000-0000-0000-0000-0000001620e1',
         '412 7th Ave, Apt 3, Brooklyn, NY 11215, USA', '00000000-0000-0000-0000-0000001620a0'
    from generate_series(1, 6) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000001620c' || n)::uuid, '00000000-0000-0000-0000-00000016200a',
         '00000000-0000-0000-0000-0000001620f2', '00000000-0000-0000-0000-0000001620e1',
         '9 Oak Ave, Austin, TX 78701, USA', '00000000-0000-0000-0000-0000001620a0'
    from generate_series(7, 8) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000001620d1', '00000000-0000-0000-0000-00000016200b', '00000000-0000-0000-0000-0000001620f3',
   '00000000-0000-0000-0000-0000001620e3', '9 Elm St', '00000000-0000-0000-0000-0000001620b0');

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
  select ('00000000-0000-0000-0000-0000001620c' || n)::uuid
$$;

-- save_place as the current caller: its outcome, or 'error <sqlstate>'.
create function pg_temp.save(job uuid, place jsonb,
  business uuid default '00000000-0000-0000-0000-00000016200a') returns text language plpgsql as $$
declare
  answer jsonb := pg_temp.try(format('select jobs.save_place(%L, %L, %L::jsonb)', business, job, place));
begin
  return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
end
$$;

-- offer_view and offer_point as the current caller.
create function pg_temp.view(job uuid,
  business uuid default '00000000-0000-0000-0000-00000016200a') returns jsonb language sql as $$
  select pg_temp.try(format('select dispatch.offer_view(%L, %L)', business, job))
$$;
create function pg_temp.point(job uuid,
  business uuid default '00000000-0000-0000-0000-00000016200a') returns text language plpgsql as $$
declare
  answer jsonb := pg_temp.try(format('select dispatch.offer_point(%L, %L)', business, job));
begin
  if answer ? 'error' then return 'error ' || (answer ->> 'error'); end if;
  if answer ->> 'outcome' = 'found' then
    return 'found ' || coalesce((answer -> 'point' ->> 'lat') || ' ' || (answer -> 'point' ->> 'lng'), 'no point');
  end if;
  return coalesce(answer ->> 'outcome', 'error none');
end
$$;

-- The saved place of a job, read as the database owner: 'city zip lat lng', 'none', or the error.
create function pg_temp.place_of(job uuid) returns text language plpgsql security definer as $$
declare
  answer text;
begin
  execute format($q$select concat_ws(' ', coalesce(city, '-'), coalesce(postal_code, '-'), lat, lng)
                      from jobs.job_places where job_id = %L$q$, job) into answer;
  return coalesce(answer, 'none');
exception when others then
  return 'error ' || sqlstate;
end
$$;

-- Reads as a signed-in user (RLS applies), then goes back to the owner.
create function pg_temp.seen_by(person uuid, statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    execute statement into answer;
  exception when others then
    answer := 'error ' || sqlstate;
  end;
  reset role;
  return answer;
end
$$;

-- Whether a role may run a function, or 'missing' when there is no such function.
create function pg_temp.may_run(who text, fn text) returns text language plpgsql as $$
begin
  if to_regprocedure(fn) is null then return 'missing'; end if;
  return has_function_privilege(who, fn, 'EXECUTE')::text;
end
$$;

-- Places saved by Olive: c1 has a city and ZIP, c2 only a ZIP, c3 none; c7 and c8 are Erin's.
select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a0');
create temp table saved_c1 as select pg_temp.save(pg_temp.job(1),
  '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}') as outcome;
select pg_temp.save(pg_temp.job(2), '{"city": null, "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}');
select pg_temp.save(pg_temp.job(7), '{"city": "Austin", "postal_code": "78701", "lat": 30.2672, "lng": -97.7431}');
select pg_temp.save(pg_temp.job(8), '{"city": "Austin", "postal_code": "78701", "lat": 30.2672, "lng": -97.7431}');
-- c1, c2 and c3 go to Ann; c1 also to Dan (who declines) and Eve.
select dispatch.send_offers('00000000-0000-0000-0000-00000016200a', pg_temp.job(1),
  array['00000000-0000-0000-0000-0000001620a1', '00000000-0000-0000-0000-0000001620a3',
        '00000000-0000-0000-0000-0000001620a4']::uuid[], null);
select dispatch.send_offers('00000000-0000-0000-0000-00000016200a', pg_temp.job(2),
  array['00000000-0000-0000-0000-0000001620a1']::uuid[], null);
select dispatch.send_offers('00000000-0000-0000-0000-00000016200a', pg_temp.job(3),
  array['00000000-0000-0000-0000-0000001620a1']::uuid[], null);
reset role;
update jobs.jobs set status = 'canceled', cancel_reason = 'Customer left', closed_at = now(),
       closed_by = '00000000-0000-0000-0000-0000001620a0'
 where id in (pg_temp.job(7), pg_temp.job(8));
select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a3');
select dispatch.decline_offer('00000000-0000-0000-0000-00000016200a', pg_temp.job(1));

-- Table and grants

select is(
  (select coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('jobs.job_places')), false)),
  true,
  'Given the new table jobs.job_places, when it is checked, then it exists with RLS on'
);

select is(
  pg_temp.seen_by('00000000-0000-0000-0000-0000001620a0', 'select count(*)::text from jobs.job_places'),
  'error 42501',
  'Given the API role and `authenticated`, when the grants are checked, then `authenticated` cannot read `jobs.job_places`'
);

select is(
  pg_temp.may_run('jovi_api', 'jobs.save_place(uuid,uuid,jsonb)') || ' '
    || pg_temp.may_run('jovi_api', 'dispatch.offer_point(uuid,uuid)') || ' '
    || pg_temp.may_run('jovi_api', 'jobs.offer_place(uuid,uuid)'),
  'true true false',
  'Given the API role, when the grants are checked, then it runs only `jobs.save_place` and `dispatch.offer_point` of the new functions'
);

-- Saving the place

select is(
  (select outcome from saved_c1) || ' ' || pg_temp.place_of(pg_temp.job(1)),
  'saved Brooklyn 11215 40.6635 -73.9826',
  'Given an owner, when they create a job with a `place`, then the job''s place is saved with its city, ZIP, lat and lng'
);

select is(
  pg_temp.place_of(pg_temp.job(3)),
  'none',
  'Given an owner, when they create a job with no `place`, then no place is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a0');
select is(
  (pg_temp.save(pg_temp.job(6), '{"city": "Brooklyn", "postal_code": "11215", "lat": 91, "lng": -73.9826}') like 'error%')::text
    || ' ' || pg_temp.place_of(pg_temp.job(6)),
  'true none',
  'Given a `place` with lat out of range, when it is saved, then it is refused and nothing is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a0');
select is(
  (pg_temp.save(pg_temp.job(6), jsonb_build_object('city', repeat('x', 101), 'postal_code', '11215', 'lat', 40.6635, 'lng', -73.9826)) like 'error%')::text
    || ' ' || pg_temp.place_of(pg_temp.job(6)),
  'true none',
  'Given a `place` with a city over 100 characters, when it is saved, then it is refused and nothing is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a0');
select pg_temp.save(pg_temp.job(4), '{"city": "Queens", "postal_code": "11101", "lat": 40.7447, "lng": -73.9485}');
select is(
  pg_temp.save(pg_temp.job(4), '{"city": "Bronx", "postal_code": "10451", "lat": 40.8200, "lng": -73.9250}')
    || ' ' || pg_temp.place_of(pg_temp.job(4)),
  'saved Bronx 10451 40.82 -73.925',
  'Given a job with a place, when the owner edits the address with a new `place`, then the new place replaces the old'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a0');
select pg_temp.save(pg_temp.job(5), '{"city": "Queens", "postal_code": "11101", "lat": 40.7447, "lng": -73.9485}');
select is(
  pg_temp.save(pg_temp.job(5), 'null') || ' ' || pg_temp.place_of(pg_temp.job(5)),
  'saved none',
  'Given a job with a place, when the owner edits the address with no `place`, then the place is cleared'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a0');
select is(
  (pg_temp.try($$select customers.erase('00000000-0000-0000-0000-00000016200a', '00000000-0000-0000-0000-0000001620f2')$$) ->> 'outcome')
    || ' ' || pg_temp.place_of(pg_temp.job(7)) || ' ' || pg_temp.place_of(pg_temp.job(8))
    || ' ' || pg_temp.place_of(pg_temp.job(1)),
  'erased none none Brooklyn 11215 40.6635 -73.9826',
  'Given a customer with jobs that have places, when the owner erases the customer, then those places are deleted'
);

-- Offer area

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.view(pg_temp.job(1)) -> 'offer' ->> 'area',
  'Brooklyn',
  'Given an open offer for a job with a place, when the tech gets the offer, then `area` is the city'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.view(pg_temp.job(2)) -> 'offer' ->> 'area',
  '11215',
  'Given a place with no city, when the tech gets the offer, then `area` is the ZIP'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  (pg_temp.view(pg_temp.job(3)) -> 'offer' ? 'area')::text || ' '
    || coalesce(pg_temp.view(pg_temp.job(3)) -> 'offer' ->> 'area', 'null'),
  'true null',
  'Given a job with no place, when the tech gets the offer, then `area` is null'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(pg_temp.view(pg_temp.job(1)) -> 'offer') k),
  array['area', 'business_id', 'job_id', 'job_type', 'scheduled_at', 'sent_at', 'state', 'urgent'],
  'Given any offer, when the tech gets it, then the answer has no street, unit, lat or lng'
);

-- Offer point (the API turns it into miles; the point never leaves the API)

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.point(pg_temp.job(1)),
  'found 40.6635 -73.9826',
  'Given an open offer for a job with a place, when the tech measures, then the API gets the job''s point'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.point(pg_temp.job(3)),
  'found no point',
  'Given a job with no place, when the tech measures, then there is no point'
);

-- Permissions

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.point(pg_temp.job(5)) || ' ' || coalesce(pg_temp.view(pg_temp.job(5)) ->> 'outcome', 'error'),
  'not_found not_found',
  'Given a tech with no offer for the job, when they get the offer or measure, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a3');
select is(
  pg_temp.point(pg_temp.job(1)),
  'not_found',
  'Given a tech who declined, when they measure, then the answer is not found (the point only while the offer is open)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select ok(
  pg_temp.point('00000000-0000-0000-0000-0000001620d1', '00000000-0000-0000-0000-00000016200b')
    in ('not_found', 'error 42501'),
  'Given a business the caller is not in, when they measure, then the answer is not found or refused, never a point'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a7');
select is(
  pg_temp.point(pg_temp.job(1)),
  'error 42501',
  'Given an owner without `job.accept` rights in a business (a role with it removed), when they measure, then it is refused'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.save(pg_temp.job(6), '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}')
    || ' ' || pg_temp.place_of(pg_temp.job(6)),
  'error 42501 none',
  'Given a tech, when they create or edit a job with a `place`, then it is refused and no place is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620b0');
select is(
  pg_temp.save(pg_temp.job(6), '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}',
               '00000000-0000-0000-0000-00000016200b')
    || ' ' || pg_temp.place_of(pg_temp.job(6)),
  'not_found none',
  'Given business A''s job, when business B''s owner saves a place for it, then the answer is not found and nothing is saved'
);

-- Taken: Ann accepts c1, so Eve's offer is taken.
select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select dispatch.accept_offer('00000000-0000-0000-0000-00000016200a', pg_temp.job(1));
select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a4');
select is(
  pg_temp.point(pg_temp.job(1)),
  'not_found',
  'Given a tech whose offer was taken, when they measure, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001620a1');
select is(
  pg_temp.point(pg_temp.job(1)),
  'not_found',
  'Given a tech who accepted the offer, when they measure, then the answer is not found (the offer is no longer open)'
);

select * from finish();
rollback;
