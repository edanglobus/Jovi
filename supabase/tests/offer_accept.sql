-- B13 acceptance: offer and accept. Spec: agent-os/specs/2026-12-14-0020-offer-accept
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (disabled) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000020a0', '+15550002010', now()),
  ('00000000-0000-0000-0000-0000000020a1', '+15550002011', now()),
  ('00000000-0000-0000-0000-0000000020a3', '+15550002013', now()),
  ('00000000-0000-0000-0000-0000000020a4', '+15550002014', now()),
  ('00000000-0000-0000-0000-0000000020b0', '+15550002020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000020a0', '+15550002010', 'Olive'),
  ('00000000-0000-0000-0000-0000000020a1', '+15550002011', 'Ann'),
  ('00000000-0000-0000-0000-0000000020a3', '+15550002013', 'Dan'),
  ('00000000-0000-0000-0000-0000000020a4', '+15550002014', 'Eve'),
  ('00000000-0000-0000-0000-0000000020b0', '+15550002020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000200a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000200b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000020ad', '00000000-0000-0000-0000-00000000200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000020ae', '00000000-0000-0000-0000-00000000200a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000020bd', '00000000-0000-0000-0000-00000000200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000200a'::uuid, '00000000-0000-0000-0000-0000000020ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a0', '00000000-0000-0000-0000-0000000020ad', true),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020ae', true),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a3', '00000000-0000-0000-0000-0000000020ae', true),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a4', '00000000-0000-0000-0000-0000000020ae', false),
  ('00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020b0', '00000000-0000-0000-0000-0000000020bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000020e1', '00000000-0000-0000-0000-00000000200a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000020e3', '00000000-0000-0000-0000-00000000200b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000020f1', '00000000-0000-0000-0000-00000000200a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000020f3', '00000000-0000-0000-0000-00000000200b', '+15553334444', null, null, 1);
-- Jobs c1-c6 in Key Pro, c9 in Bob Locks. All start new.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, urgent, created_by)
  select ('00000000-0000-0000-0000-0000000020c' || n)::uuid, '00000000-0000-0000-0000-00000000200a',
         '00000000-0000-0000-0000-0000000020f1', '00000000-0000-0000-0000-0000000020e1',
         '1 Main St, Austin', 'Gate 42', '{"car_make": "Honda"}', true, '00000000-0000-0000-0000-0000000020a0'
    from generate_series(1, 6) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000020c9', '00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020f3',
   '00000000-0000-0000-0000-0000000020e3', '9 Elm St', '00000000-0000-0000-0000-0000000020b0');
-- c6 walks the legal order to done (B14 rejects a jump).
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000020a1' where id = '00000000-0000-0000-0000-0000000020c6';
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000020c6';
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000000020c6';
update jobs.jobs set status = 'done' where id = '00000000-0000-0000-0000-0000000020c6';

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.status_of(job uuid) returns text language sql security definer as $$
  select status from jobs.jobs where id = job
$$;
create function pg_temp.answer_of(job uuid, tech uuid) returns text language sql security definer as $$
  select answer from dispatch.job_offers o where o.job_id = job and o.tech_id = tech
$$;

create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000020c' || n)::uuid
$$;

-- Sending offers

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a0');
select results_eq(
  $$select a ->> 'outcome', a #>> '{job,status}',
           (select array_agg(o ->> 'tech_id' order by o ->> 'tech_id') from jsonb_array_elements(a -> 'offers') o)
      from (select dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(1),
              array['00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a3']::uuid[], null) a) s$$,
  $$values ('sent', 'offered', array['00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a3'])$$,
  'Given a new job, when the owner sends it to two techs, then it is offered and each tech has one open offer'
);

select results_eq(
  $$select (select array_agg(o ->> 'tech_id' order by o ->> 'tech_id') from jsonb_array_elements(a -> 'offers') o)
      from (select dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(2), null, null) a) s$$,
  $$values (array['00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a3'])$$,
  'Given a new job, when the owner sends it to all, then everyone active who can accept gets an offer, except the owner and disabled techs'
);

select results_eq(
  $$select a ->> 'outcome', a -> 'tech_ids',
           pg_temp.status_of(pg_temp.job(3))
      from (select dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(3),
              array['00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a4',
                    '00000000-0000-0000-0000-0000000020b0']::uuid[], null) a) s$$,
  $$values ('bad_techs', '["00000000-0000-0000-0000-0000000020a4", "00000000-0000-0000-0000-0000000020b0"]'::jsonb, 'new')$$,
  'Given a disabled tech or a person of another business in the list, when the owner sends, then the answer names that id and nothing is sent'
);

select dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(3),
  array['00000000-0000-0000-0000-0000000020a1']::uuid[], null);
select results_eq(
  $$select (select array_agg(o ->> 'tech_id' order by o ->> 'tech_id') from jsonb_array_elements(a -> 'offers') o)
      from (select dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(3),
              array['00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a3']::uuid[], null) a) s$$,
  $$values (array['00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a3'])$$,
  'Given an offered job, when the owner sends it to one more tech, then that tech gets an offer and the others keep theirs'
);

select results_eq(
  $$values (dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(6), null, null) ->> 'outcome'),
           (dispatch.assign_job('00000000-0000-0000-0000-00000000200a', pg_temp.job(6), '00000000-0000-0000-0000-0000000020a1') ->> 'outcome')$$,
  $$values ('not_open'), ('not_open')$$,
  'Given an accepted, done or canceled job, when the owner sends or assigns it, then the answer is not open'
);

select results_eq(
  $$values (dispatch.send_offers('00000000-0000-0000-0000-00000000200a', pg_temp.job(9), null, null) ->> 'outcome'),
           (dispatch.assign_job('00000000-0000-0000-0000-00000000200a', pg_temp.job(9), '00000000-0000-0000-0000-0000000020a1') ->> 'outcome')$$,
  $$values ('not_found'), ('not_found')$$,
  'Given a job of another business, when the owner sends or assigns it, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a1');
select results_eq(
  $$values (pg_temp.fails_with($q$select dispatch.send_offers('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c4', null, null)$q$, '42501')),
           (pg_temp.fails_with($q$select dispatch.assign_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c4', '00000000-0000-0000-0000-0000000020a1')$q$, '42501'))$$,
  $$values (true), (true)$$,
  'Given a tech, when they send or assign a job, then the database rejects it'
);

-- The tech's offer, before accepting

select results_eq(
  $$select a ->> 'outcome', a #>> '{offer,job_type,name}', (a #>> '{offer,urgent}')::boolean,
           a #>> '{offer,state}',
           (select array_agg(k order by k) from jsonb_object_keys(a -> 'offer') k)
      from (select dispatch.offer_view('00000000-0000-0000-0000-00000000200a', pg_temp.job(1)) a) s$$,
  -- B62 adds area (city, else ZIP), never the street. B898 adds money.
  $$values ('found', 'Car lockout', true, 'open',
            array['area', 'business_id', 'job_id', 'job_type', 'money', 'scheduled_at', 'sent_at', 'state', 'urgent'])$$,
  'Given an open offer, when the tech reads it, then they get job type, urgency, time and state, and no address, notes, custom fields or customer'
);

select results_eq(
  $$values (dispatch.offer_view('00000000-0000-0000-0000-00000000200a', pg_temp.job(4)) ->> 'outcome'),
           (dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(4)) ->> 'outcome')$$,
  $$values ('not_found'), ('not_found')$$,
  'Given no offer to the caller, when they read or accept it, then the answer is not found'
);

-- Accepting: Ann and Dan both have job 1

select results_eq(
  $$select a ->> 'outcome', a #>> '{job,status}', a #>> '{job,tech_id}', a #>> '{job,address}',
           a #>> '{customer,phone}', a #>> '{customer,name}',
           (select array_agg(k order by k) from jsonb_object_keys(a -> 'customer') k)
      from (select dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(1)) a) s$$,
  $$values ('accepted', 'accepted', '00000000-0000-0000-0000-0000000020a1', '1 Main St, Austin',
            '+15551112222', 'Carla', array['name', 'phone'])$$,
  'Given an open offer, when the tech accepts, then the job is accepted with them as its tech, and they get the job and the customer''s phone'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a3');
select results_eq(
  $$values (dispatch.offer_view('00000000-0000-0000-0000-00000000200a', pg_temp.job(1)) #>> '{offer,state}'),
           (dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(1)) ->> 'outcome')$$,
  $$values ('taken'), ('taken')$$,
  'Given two techs with offers, when the first accepts, then the second''s offer is taken and their accept answers taken'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a1');
select results_eq(
  $$select a ->> 'outcome', a #>> '{job,tech_id}'
      from (select dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(1)) a) s$$,
  $$values ('accepted', '00000000-0000-0000-0000-0000000020a1')$$,
  'Given an accepted offer, when the same tech accepts again, then they get the same answer'
);

-- Declining: Ann has job 2 (sent to all)
select results_eq(
  $$values (dispatch.decline_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(2)) ->> 'outcome'),
           (dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(2)) ->> 'outcome'),
           (dispatch.decline_offer('00000000-0000-0000-0000-00000000200a', pg_temp.job(2)) ->> 'outcome')$$,
  $$values ('declined'), ('not_found'), ('answered')$$,
  'Given an open offer, when the tech declines, then it is declined and accept answers not found; declining again answers already answered'
);

-- Eve was offered job 5 before she was disabled.
reset role;
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000000200a', pg_temp.job(5), '00000000-0000-0000-0000-0000000020a4',
   '00000000-0000-0000-0000-0000000020a0');
update jobs.jobs set status = 'offered' where id = pg_temp.job(5);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a4');
select results_eq(
  $$select count(*)::int from (values
      ($q$select dispatch.offer_view('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c5')$q$),
      ($q$select dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c5')$q$),
      ($q$select dispatch.decline_offer('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c5')$q$)) calls(q)
     where not pg_temp.fails_with(q, '42501')$$,
  $$values (0)$$,
  'Given a disabled tech with an open offer, when they read, accept or decline it, then the database rejects it'
);

-- Direct assign

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a0');
select results_eq(
  $$select a ->> 'outcome', a #>> '{job,status}', a #>> '{job,tech_id}',
           pg_temp.answer_of(pg_temp.job(5), '00000000-0000-0000-0000-0000000020a4')
      from (select dispatch.assign_job('00000000-0000-0000-0000-00000000200a', pg_temp.job(5),
              '00000000-0000-0000-0000-0000000020a3') a) s$$,
  $$values ('assigned', 'accepted', '00000000-0000-0000-0000-0000000020a3', 'taken')$$,
  'Given a new or offered job, when the owner assigns it to a tech, then it is accepted with that tech and open offers turn taken'
);

select results_eq(
  $$select a ->> 'outcome', a #>> '{job,tech_id}'
      from (select dispatch.assign_job('00000000-0000-0000-0000-00000000200a', pg_temp.job(4),
              '00000000-0000-0000-0000-0000000020a0') a) s$$,
  $$values ('assigned', '00000000-0000-0000-0000-0000000020a0')$$,
  'Given a new job, when the owner assigns it to themselves, then it is accepted with them as its tech'
);

select results_eq(
  $$select a ->> 'outcome', pg_temp.status_of(pg_temp.job(3))
      from (select dispatch.assign_job('00000000-0000-0000-0000-00000000200a', pg_temp.job(3),
              '00000000-0000-0000-0000-0000000020a4') a) s$$,
  $$values ('bad_tech', 'offered')$$,
  'Given a disabled tech, when the owner assigns a job to them, then the answer is a bad tech and nothing changes'
);

-- All fixture jobs are "now" jobs made at the same moment, so a3 already holds c5 at this time:
-- the owner assigns anyway (B23 overlap rule, tested in calendar.sql).
select results_eq(
  $$select a ->> 'outcome',
           pg_temp.answer_of(pg_temp.job(3), '00000000-0000-0000-0000-0000000020a3'),
           pg_temp.answer_of(pg_temp.job(3), '00000000-0000-0000-0000-0000000020a1')
      from (select dispatch.assign_job('00000000-0000-0000-0000-00000000200a', pg_temp.job(3),
              '00000000-0000-0000-0000-0000000020a3', true) a) s$$,
  $$values ('assigned', 'accepted', 'taken')$$,
  'Given a tech with an open offer, when the owner assigns the job to them, then their offer is accepted and the others are taken'
);

-- Bob Locks has no one else who can accept.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000020b0');
select is(
  dispatch.send_offers('00000000-0000-0000-0000-00000000200b', pg_temp.job(9), null, null) ->> 'outcome',
  'no_techs',
  'Given a business where no one else can accept, when the owner sends to all, then the answer is no techs'
);
reset role;

-- Reading the tables as a signed-in user
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000020a1', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table ann_sees as
  select (select array_agg(distinct tech_id) from dispatch.job_offers) as offer_techs,
         (select array_agg(id order by id) from jobs.jobs) as jobs;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000020a0', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table olive_sees as select array_agg(distinct business_id) as ids, count(*)::int as n from dispatch.job_offers;
reset role;
select results_eq(
  $$select a.offer_techs, a.jobs, o.ids, o.n from ann_sees a, olive_sees o$$,
  $$values (array['00000000-0000-0000-0000-0000000020a1'::uuid], array['00000000-0000-0000-0000-0000000020c1'::uuid],
            array['00000000-0000-0000-0000-00000000200a'::uuid],
            (select count(*)::int from dispatch.job_offers))$$,
  'Given jobs and offers, when a tech reads the tables, then they see only their own offers and the active jobs given to them, never a job they only have an offer for; the owner sees the business''s offers'
);

select is(
  (select array_agg(a.attname::text order by a.attname)
     from pg_attribute a
    where a.attrelid = 'dispatch.job_offers'::regclass and a.attnum > 0 and not a.attisdropped
      and not exists (select 1 from audit.columns c
                       where c.table_name = 'dispatch.job_offers' and c.column_name = a.attname
                         and not c.personal)),
  null,
  'Given the offers table, when its audit is checked, then every column is listed and none is personal'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['dispatch.send_offers(uuid,uuid,uuid[],text)', 'dispatch.assign_job(uuid,uuid,uuid,boolean)',
                       'dispatch.offer_view(uuid,uuid)', 'dispatch.accept_offer(uuid,uuid)',
                       'dispatch.decline_offer(uuid,uuid)', 'jobs.dispatch_view(uuid,uuid)',
                       'jobs.mark_offered(uuid)', 'jobs.give_to(uuid,uuid,text[])',
                       'customers.contact_by_id(uuid,uuid)', 'identity.accepter_ids(uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f like 'dispatch.%')),
  '{}'::text[],
  'Given the dispatch functions, when their grants are checked, then the API role runs only the five dispatch functions and the jobs doors are granted to no one'
);

select * from finish();
rollback;
