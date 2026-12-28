-- B376 acceptance: the caller's own open offers in one list.
-- Spec: agent-os/specs/2026-12-22-1805-open-offers
-- The API calls dispatch.my_open_offers() as the role jovi_api with the caller's claims.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Olive owns Key Pro (New York), Bob owns Bob Locks (Chicago). Ann is a tech in both, Dan only in
-- Key Pro.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000003760a0', '+15553760010', now()),
  ('00000000-0000-0000-0000-0000003760a1', '+15553760020', now()),
  ('00000000-0000-0000-0000-0000003760a2', '+15553760030', now()),
  ('00000000-0000-0000-0000-0000003760b0', '+15553760040', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000003760a0', '+15553760010', 'Olive'),
  ('00000000-0000-0000-0000-0000003760a1', '+15553760020', 'Ann'),
  ('00000000-0000-0000-0000-0000003760a2', '+15553760030', 'Dan'),
  ('00000000-0000-0000-0000-0000003760b0', '+15553760040', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000037600a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000037600b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000003760ad', '00000000-0000-0000-0000-00000037600a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000003760ae', '00000000-0000-0000-0000-00000037600a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000003760bd', '00000000-0000-0000-0000-00000037600b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000003760be', '00000000-0000-0000-0000-00000037600b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.id in ('00000000-0000-0000-0000-0000003760ad', '00000000-0000-0000-0000-0000003760bd')
      or (r.id in ('00000000-0000-0000-0000-0000003760ae', '00000000-0000-0000-0000-0000003760be')
          and p.key in ('job.accept', 'job.update_status', 'job.close'));
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760a0', '00000000-0000-0000-0000-0000003760ad', true),
  ('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760a1', '00000000-0000-0000-0000-0000003760ae', true),
  ('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760a2', '00000000-0000-0000-0000-0000003760ae', true),
  ('00000000-0000-0000-0000-00000037600b', '00000000-0000-0000-0000-0000003760b0', '00000000-0000-0000-0000-0000003760bd', true),
  ('00000000-0000-0000-0000-00000037600b', '00000000-0000-0000-0000-0000003760a1', '00000000-0000-0000-0000-0000003760be', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000003760e1', '00000000-0000-0000-0000-00000037600a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000003760e2', '00000000-0000-0000-0000-00000037600b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000003760f1', '00000000-0000-0000-0000-00000037600a', '+15553760091', 'Carla', '412 7th Ave', 6),
  ('00000000-0000-0000-0000-0000003760f2', '00000000-0000-0000-0000-00000037600b', '+15553760092', 'Erin', '9 Elm St', 1);
-- c1 to c6 are Key Pro's, d1 is Bob Locks'.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at,
                       urgent, quoted_price_cents, notes)
  select ('00000000-0000-0000-0000-0000003760c' || n)::uuid, '00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760f1', '00000000-0000-0000-0000-0000003760e1',
         '412 7th Ave, Brooklyn, NY 11215', '00000000-0000-0000-0000-0000003760a0', '2031-01-06 22:00Z', n = 1, 9500, 'Gate 42'
    from generate_series(1, 6) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at) values
  ('00000000-0000-0000-0000-0000003760d1', '00000000-0000-0000-0000-00000037600b', '00000000-0000-0000-0000-0000003760f2', '00000000-0000-0000-0000-0000003760e2', '9 Elm St', '00000000-0000-0000-0000-0000003760b0', null);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000003760' || person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- The caller's list. Until the function exists each test fails on its own, not the whole file.
create function pg_temp.mine() returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select dispatch.my_open_offers()' into answer;
  return answer;
exception when undefined_function then
  return '[{"job_id": "dispatch.my_open_offers is missing"}]'::jsonb;
end
$$;
-- Short job ids of a list, in its order.
create function pg_temp.ids(list jsonb) returns text language sql as $$
  select coalesce(string_agg(right(x ->> 'job_id', 2), ',' order by o), '')
    from jsonb_array_elements(list) with ordinality as l(x, o)
$$;
create function pg_temp.may_run(who text, fn text) returns text language sql as $$
  select case when to_regprocedure(fn) is null then 'missing'
              else has_function_privilege(who, to_regprocedure(fn), 'EXECUTE')::text end
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- Ann holds an offer on every job; Dan on c3 (he takes it) and c6. c5 is canceled.
select pg_temp.as_caller('a1');
insert into answers values ('none yet', pg_temp.mine());
select pg_temp.as_caller('a0');
select jobs.save_place('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c1',
  '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}');
select dispatch.send_offers('00000000-0000-0000-0000-00000037600a', ('00000000-0000-0000-0000-0000003760c' || n)::uuid, array['00000000-0000-0000-0000-0000003760a1']::uuid[], null)
  from unnest(array[1, 2, 4, 5]) n;
select dispatch.send_offers('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c3', array['00000000-0000-0000-0000-0000003760a1', '00000000-0000-0000-0000-0000003760a2']::uuid[], null);
select dispatch.send_offers('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c6', array['00000000-0000-0000-0000-0000003760a2']::uuid[], null);
select pg_temp.as_caller('b0');
select dispatch.send_offers('00000000-0000-0000-0000-00000037600b', '00000000-0000-0000-0000-0000003760d1', array['00000000-0000-0000-0000-0000003760a1']::uuid[], null);
reset role;
-- One transaction has one now(): give each offer its own sent time. c2 is the newest.
update dispatch.job_offers set sent_at = '2031-01-06 12:00Z' where job_id = '00000000-0000-0000-0000-0000003760c1';
update dispatch.job_offers set sent_at = '2031-01-06 12:05Z' where job_id = '00000000-0000-0000-0000-0000003760d1';
update dispatch.job_offers set sent_at = '2031-01-06 12:10Z' where job_id = '00000000-0000-0000-0000-0000003760c2';

select pg_temp.as_caller('a1');
insert into answers values ('before answers', pg_temp.mine());
select dispatch.decline_offer('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c4');
select pg_temp.as_caller('a2');
select dispatch.accept_offer('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c3');
insert into answers values ('dan', pg_temp.mine());
select pg_temp.as_caller('a0');
select jobs.cancel_job('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c5', 'Customer called off');
select pg_temp.as_caller('a1');
insert into answers values ('ann', pg_temp.mine());
insert into answers values ('one', dispatch.offer_view('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c1') -> 'offer');
reset role;

select is(
  (select x - 'sent_at' - 'money' || jsonb_build_object('sent_at', (x ->> 'sent_at')::timestamptz = '2031-01-06 12:00Z',
                                              'scheduled_at', (x ->> 'scheduled_at')::timestamptz = '2031-01-06 22:00Z')
     from answers, jsonb_array_elements(answer) x where name = 'ann' and x ->> 'job_id' like '%c1'),
  jsonb_build_object('job_id', '00000000-0000-0000-0000-0000003760c1', 'business_id', '00000000-0000-0000-0000-00000037600a', 'job_type', '{"name": "Car lockout", "icon": "car"}'::jsonb,
                     'urgent', true, 'scheduled_at', true, 'sent_at', true, 'state', 'open', 'area', 'Brooklyn'),
  'Given two open offers, then the API lists them with type, time, area and sent time, and no address, phone or customer name (the price: offer_money_and_undo.sql)'
);
select is(
  (select string_agg(name || ' ' || jsonb_array_length(answer), ',' order by name desc)
     from answers where name in ('before answers', 'ann'))
    || ' ' || (select (pg_temp.ids(answer) ~ 'c3|c4|c5')::text from answers where name = 'ann')
    || ' ' || (select (pg_temp.ids(answer) ~ 'c3')::text from answers where name = 'dan'),
  'before answers 6,ann 3 false false',
  'Given an accepted, declined or expired offer, then it is not listed'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'ann'),
  'c2,d1,c1',
  'Given two open offers, then the newest sent comes first'
);
select is(
  (select string_agg(distinct right(x ->> 'business_id', 1), ',') from answers, jsonb_array_elements(answer) x
    where name = 'ann')
    || ' ' || (select right(x ->> 'business_id', 1) from answers, jsonb_array_elements(answer) x
                where name = 'ann' and x ->> 'job_id' like '%d1'),
  'a,b b',
  'Given open offers in two businesses, then one list has both, each with its business id'
);
select is(
  (select x from answers, jsonb_array_elements(answer) x where name = 'ann' and x ->> 'job_id' like '%c1'),
  (select answer from answers where name = 'one'),
  'Given an open offer, then the list has the same fields and values as `getOffer`'
);
select is(
  (select answer from answers where name = 'none yet'),
  '[]'::jsonb,
  'Given no open offer, then the list is empty'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'dan')
    || ' ' || (select (pg_temp.ids(answer) ~ 'c6')::text from answers where name = 'ann'),
  'c6 false',
  'Given another tech''s open offer, then it is not listed'
);

-- Same sent time: the lower job id comes first, whatever order the offers were sent in.
update dispatch.job_offers set sent_at = '2031-01-06 12:05Z' where job_id = '00000000-0000-0000-0000-0000003760c2';
select pg_temp.as_caller('a1');
insert into answers values ('tie', pg_temp.mine());
reset role;
select is(
  (select pg_temp.ids(answer) from answers where name = 'tie'),
  'c2,d1,c1',
  'Given two offers sent at the same time, then the lower job id comes first'
);

update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000003760c1';
select pg_temp.as_caller('a1');
insert into answers values ('deleted', pg_temp.mine());
insert into answers values ('deleted one', dispatch.offer_view('00000000-0000-0000-0000-00000037600a', '00000000-0000-0000-0000-0000003760c1'));
reset role;
select is(
  (select pg_temp.ids(answer) from answers where name = 'deleted')
    || ' ' || (select answer ->> 'outcome' from answers where name = 'deleted one'),
  'c2,d1 not_found',
  'Given an open offer on a deleted job, then it is not listed and its page is not found'
);
update jobs.jobs set deleted_at = null where id = '00000000-0000-0000-0000-0000003760c1';

update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000037600b' and user_id = '00000000-0000-0000-0000-0000003760a1';
select pg_temp.as_caller('a1');
insert into answers values ('off in b', pg_temp.mine());
reset role;
select is(
  (select pg_temp.ids(answer) from answers where name = 'off in b'),
  'c2,c1',
  'Given a tech turned off in one business, then that business''s offers are not listed'
);

delete from identity.role_permissions where role_id = '00000000-0000-0000-0000-0000003760ae' and permission_key = 'job.accept';
select pg_temp.as_caller('a1');
insert into answers values ('no accept', pg_temp.mine());
reset role;
select is(
  (select answer from answers where name = 'no accept'),
  '[]'::jsonb,
  'Given a member who can''t accept jobs any more, then their offers are not listed'
);

select is(
  (select string_agg(r || ' ' || pg_temp.may_run(r, 'dispatch.my_open_offers()'), ',' order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r),
  'anon false,authenticated false,jovi_api true,service_role false',
  'Given a role other than the API, when it calls the new functions, then it is refused'
);
select is(
  (select string_agg(distinct pg_temp.may_run(r, f), ',')
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r,
          unnest(array['dispatch.offer_card(dispatch.job_offers)', 'jobs.offer_job(uuid, uuid)']) f),
  'false',
  'and the doors dispatch.offer_card and jobs.offer_job are granted to no one'
);

select * from finish();
rollback;
