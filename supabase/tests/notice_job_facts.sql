-- B886 acceptance: what a notice says about its job. Spec: agent-os/specs/2026-12-27-2050-notice-facts
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000088600' || s)::uuid
$$;
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'jovi_api', true);
  perform set_config('request.jwt.claims',
                     json_build_object('sub', person, 'role', 'authenticated')::text, true);
end $$;

-- Bob owns Bob Locks. d2 was added by Ann, has no town, and is Dan's since 12:00. Gil left Key Pro.
-- Olive owns Key Pro; Ann Lee and Dan are its techs. d1 was taken by Ann, handed back, and is Dan's now.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15558860010', now()), (pg_temp.id('a1'), '+15558860011', now()),
  (pg_temp.id('a2'), '+15558860012', now()), (pg_temp.id('a3'), '+15558860013', now()),
  (pg_temp.id('a4'), '+15558860014', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15558860010', 'Olive'), (pg_temp.id('a1'), '+15558860011', 'Ann Lee'),
  (pg_temp.id('a2'), '+15558860012', 'Dan'), (pg_temp.id('a3'), '+15558860013', 'Gil'),
  (pg_temp.id('a4'), '+15558860014', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all select pg_temp.id('0a'), pg_temp.id('ae'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), true),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), true),
  (pg_temp.id('0a'), pg_temp.id('a3'), pg_temp.id('ad'), false),
  (pg_temp.id('0b'), pg_temp.id('a4'), pg_temp.id('bd'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551112222', 'Carla', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       scheduled_at, quoted_price_cents, created_by) values
  (pg_temp.id('d1'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), 'accepted',
   pg_temp.id('a2'), '1 Main St, Austin', true, '2031-01-06 21:00+00', 18000, pg_temp.id('a0'));
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, accepted_at,
                       address, created_by) values
  (pg_temp.id('d2'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), 'accepted',
   pg_temp.id('a2'), '2031-01-05 12:00+00', '2 Main St', pg_temp.id('a1'));
insert into jobs.tech_adds (business_id, job_id, added_by) values
  (pg_temp.id('0a'), pg_temp.id('d2'), pg_temp.id('a1'));
insert into jobs.job_places (business_id, job_id, lat, lng, city, postal_code) values
  (pg_temp.id('0a'), pg_temp.id('d1'), 30.27, -97.74, 'Austin', '78701'),
  (pg_temp.id('0a'), pg_temp.id('d2'), 30.27, -97.74, null, '78702');
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, occurred_at) values
  (pg_temp.id('0a'), pg_temp.id('d1'), 'offered', 'accepted', pg_temp.id('a1'), '2031-01-05 10:00+00'),
  (pg_temp.id('0a'), pg_temp.id('d1'), 'offered', 'accepted', pg_temp.id('a2'), '2031-01-05 12:00+00');
insert into dispatch.hand_backs (business_id, job_id, tech_id, reason, from_status, created_at) values
  (pg_temp.id('0a'), pg_temp.id('d1'), pg_temp.id('a1'), 'too_far', 'accepted', '2031-01-05 11:00+00');
insert into messaging.notifications (id, business_id, user_id, category, job_id, created_at) values
  (pg_temp.id('b1'), pg_temp.id('0a'), pg_temp.id('a0'), 'job_taken', pg_temp.id('d1'), '2031-01-05 10:00:01+00'),
  (pg_temp.id('b2'), pg_temp.id('0a'), pg_temp.id('a0'), 'job_handed_back', pg_temp.id('d1'), '2031-01-05 11:00:01+00'),
  (pg_temp.id('b3'), pg_temp.id('0a'), pg_temp.id('a0'), 'job_taken', pg_temp.id('d1'), '2031-01-05 12:00:01+00'),
  (pg_temp.id('b4'), pg_temp.id('0a'), pg_temp.id('a0'), 'evening_summary', null, '2031-01-05 13:00+00'),
  (pg_temp.id('b5'), pg_temp.id('0a'), pg_temp.id('a2'), 'job_changed', pg_temp.id('d1'), '2031-01-05 14:00+00'),
  (pg_temp.id('b6'), pg_temp.id('0a'), pg_temp.id('a1'), 'job_changed', pg_temp.id('d1'), '2031-01-05 14:00+00'),
  (pg_temp.id('c1'), pg_temp.id('0a'), pg_temp.id('a0'), 'job_added', pg_temp.id('d2'), '2031-01-05 09:00+00'),
  (pg_temp.id('c2'), pg_temp.id('0a'), pg_temp.id('a0'), 'job_stuck', pg_temp.id('d2'), '2031-01-05 11:30+00'),
  (pg_temp.id('c3'), pg_temp.id('0a'), pg_temp.id('a0'), 'job_closed', pg_temp.id('d2'), '2031-01-05 15:00+00'),
  (pg_temp.id('c4'), pg_temp.id('0a'), pg_temp.id('a0'), 'fix_requested', pg_temp.id('d2'), '2031-01-05 16:00+00'),
  (pg_temp.id('c5'), pg_temp.id('0a'), pg_temp.id('a3'), 'job_taken', pg_temp.id('d1'), '2031-01-05 10:00:01+00'),
  (pg_temp.id('c6'), pg_temp.id('0b'), pg_temp.id('a4'), 'evening_summary', null, '2031-01-05 10:00:01+00');

create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;
select pg_temp.as_caller(pg_temp.id('a0'));
insert into answers select n, messaging.notice_facts(pg_temp.id(n)) from unnest(array['b1', 'b2', 'b3', 'b4', 'c1', 'c2', 'c3', 'c4', 'c6']) n;
insert into answers values
  ('b5 as olive', messaging.notice_facts(pg_temp.id('b5'))),
  ('page', messaging.notifications_page(pg_temp.id('0a'), null, null, 20));
select pg_temp.as_caller(pg_temp.id('a2'));
insert into answers values ('b5', messaging.notice_facts(pg_temp.id('b5')));
select pg_temp.as_caller(pg_temp.id('a1'));
insert into answers values ('b6', messaging.notice_facts(pg_temp.id('b6')));
select pg_temp.as_caller(pg_temp.id('a3'));
insert into answers values ('c5', messaging.notice_facts(pg_temp.id('c5')));
reset role;
create function pg_temp.said(n text) returns jsonb language sql as $$
  select a.answer from answers a where a.name = said.n
$$;

select is(
  pg_temp.said('b1'),
  '{"time_zone": "America/New_York", "job_change": null, "facts": {"job_type": "Rekey", "area": "Austin", "urgent": true, "scheduled_at": "2031-01-06T21:00:00+00:00", "tech_first_name": "Ann"}}'::jsonb,
  'Given a job Ann took and Dan holds now, when the owner''s notice is read, then it says the work, the town, the time, urgent and Ann, and never the customer, the street or an amount'
);
select is(pg_temp.said('b2') #>> '{facts,tech_first_name}', 'Ann',
  'Given a job handed back, when the notice is read, then it names who handed it back');
select is(pg_temp.said('b3') #>> '{facts,tech_first_name}', 'Dan',
  'Given the job taken again, when that notice is read, then it names who took it then');
select is(pg_temp.said('b4') -> 'facts', 'null'::jsonb,
  'Given a notice about no job, then its facts are null');
select is(
  (select array_agg(n #>> '{job,tech_first_name}' order by n ->> 'created_at')
     from jsonb_array_elements(pg_temp.said('page') -> 'notifications') n),
  array['Ann', 'Ann', 'Ann', null, 'Dan', null, 'Dan', 'Dan'],
  'Given the notices page, then each row carries the same facts');
select is(pg_temp.said('b5 as olive'), null::jsonb,
  'Given another person''s notice, when its facts are asked, then nothing is answered');

select is(
  pg_temp.said('b5') -> 'facts',
  '{"job_type": "Rekey", "area": "Austin", "urgent": true, "scheduled_at": "2031-01-06T21:00:00+00:00", "tech_first_name": null}'::jsonb,
  'Given a tech''s own job, when their notice is read, then it names no tech');
select is(pg_temp.said('b6') -> 'facts', 'null'::jsonb,
  'Given a tech who no longer has the job, then its facts are null');

select is(
  (select array_agg(pg_temp.said(n) #>> '{facts,tech_first_name}' order by n) from unnest(array['c1', 'c2', 'c3', 'c4']) n),
  array['Ann', null, 'Dan', 'Dan'],
  'Given a job Ann added that is Dan''s since noon, then added names Ann, closed and fix asked name Dan, and stuck from before noon names nobody');
select is(pg_temp.said('c1') #>> '{facts,area}', '78702',
  'Given a job with no town, when its notice is read, then the postal code stands for it');
select is(pg_temp.said('c5'), null::jsonb,
  'Given a person who left the business, when they ask an old notice, then nothing is answered');
select is(pg_temp.said('c6'), null::jsonb,
  'Given a notice of another business, when the owner asks it, then nothing is answered');
select is(
  array[has_function_privilege('jovi_api', 'messaging.notice_facts(uuid)', 'execute'),
        has_function_privilege('authenticated', 'messaging.notice_facts(uuid)', 'execute'),
        has_function_privilege('jovi_api', 'messaging.job_facts(messaging.notifications)', 'execute')],
  array[true, false, false],
  'Only the API may ask the facts of a notice, and only through its own door');

select * from finish();
rollback;
