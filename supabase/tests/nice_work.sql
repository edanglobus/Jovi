-- B867 acceptance: "Nice work". Spec: agent-os/specs/2026-12-27-1520-nice-work
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (left) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000031a0', '+15550003110', now()),
  ('00000000-0000-0000-0000-0000000031a1', '+15550003111', now()),
  ('00000000-0000-0000-0000-0000000031a3', '+15550003113', now()),
  ('00000000-0000-0000-0000-0000000031a4', '+15550003114', now()),
  ('00000000-0000-0000-0000-0000000031b0', '+15550003120', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000031a0', '+15550003110', 'Olive'),
  ('00000000-0000-0000-0000-0000000031a1', '+15550003111', 'Ann'),
  ('00000000-0000-0000-0000-0000000031a3', '+15550003113', 'Dan'),
  ('00000000-0000-0000-0000-0000000031a4', '+15550003114', 'Eve'),
  ('00000000-0000-0000-0000-0000000031b0', '+15550003120', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000310a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000310b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000031ad', '00000000-0000-0000-0000-00000000310a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000031ae', '00000000-0000-0000-0000-00000000310a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000031bd', '00000000-0000-0000-0000-00000000310b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000310a'::uuid, '00000000-0000-0000-0000-0000000031ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a0', '00000000-0000-0000-0000-0000000031ad', true),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a1', '00000000-0000-0000-0000-0000000031ae', true),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a3', '00000000-0000-0000-0000-0000000031ae', true),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a4', '00000000-0000-0000-0000-0000000031ae', false),
  ('00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031b0', '00000000-0000-0000-0000-0000000031bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000031e1', '00000000-0000-0000-0000-00000000310a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000031e3', '00000000-0000-0000-0000-00000000310b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-00000000310a', '+15551113333', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000031f2', '00000000-0000-0000-0000-00000000310a', '+15551114444', 'Dora', '2 Main St', 1);
-- Ann closed 101 jobs of Carla, a minute apart: the 100th and its neighbours are asked for by number.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents)
select md5('nice ' || n)::uuid, '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St',
       '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a1', now() - interval '1 day' + n * interval '1 minute',
       '00000000-0000-0000-0000-0000000031a1', 10000, 'cash', 'tech', 40, 4000, 6000
  from generate_series(1, 101) n;
-- d1 Dan's, for Dora; d2 Eve's; d3 the owner's own; d4 Dan's open one; d5 canceled; d6 a copy.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents) values
  ('00000000-0000-0000-0000-0000000031d1', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f2', '00000000-0000-0000-0000-0000000031e1', '2 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a3', now(), '00000000-0000-0000-0000-0000000031a3', 10000, 'cash', 'tech', 40, 4000, 6000),
  ('00000000-0000-0000-0000-0000000031d2', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a4', now(), '00000000-0000-0000-0000-0000000031a4', 10000, 'cash', 'tech', 40, 4000, 6000),
  ('00000000-0000-0000-0000-0000000031d3', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a0', now(), '00000000-0000-0000-0000-0000000031a0', 10000, 'cash', 'tech', 40, 4000, 6000);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  ('00000000-0000-0000-0000-0000000031d4', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'accepted', '00000000-0000-0000-0000-0000000031a3');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at, closed_by, cancel_reason) values
  ('00000000-0000-0000-0000-0000000031d5', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'canceled', '00000000-0000-0000-0000-0000000031a3', now(), '00000000-0000-0000-0000-0000000031a3', 'Changed their mind');
-- Only a real pass makes a copy (`jobs.guard_copy`), and closes it.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, is_copy, number, duration_minutes) values
  ('00000000-0000-0000-0000-0000000031d6', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a3', now(), '00000000-0000-0000-0000-0000000031a3', 10000, 'cash', 'tech', 40, 4000, 6000, true, 1999, 30);
-- d7: no tech, as every imported job.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, closed_at, closed_by, number, duration_minutes) values
  ('00000000-0000-0000-0000-0000000031d7', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', now(), '00000000-0000-0000-0000-0000000031a0', 1998, 30);
set local session_replication_role = origin;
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

create function pg_temp.nth(n integer) returns uuid language sql as $$ select md5('nice ' || nth.n)::uuid $$;
create function pg_temp.d(n integer) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000031d' || d.n)::uuid
$$;
create function pg_temp.side(job uuid) returns jsonb language sql as $$
  select jobs.job_thanks('00000000-0000-0000-0000-00000000310a', side.job)
$$;
create function pg_temp.give(job uuid, body text default null) returns text language sql as $$
  select jobs.give_thanks('00000000-0000-0000-0000-00000000310a', give.job, give.body)
$$;
create temp table kept (id uuid);
grant select, insert on kept to jovi_api;

-- The owner's side
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is(pg_temp.side(pg_temp.d(1)), '{"jobs_done": null, "sent": null}'::jsonb,
  'Given a tech''s done job, when the owner reads it, then something can be sent');
select is(array[pg_temp.side(pg_temp.nth(99)) ->> 'jobs_done', pg_temp.side(pg_temp.nth(100)) ->> 'jobs_done', pg_temp.side(pg_temp.nth(101)) ->> 'jobs_done'],
  array[null, '100', null], 'Given Ann''s 101 done jobs, then only the 100th says so');
select is((select count(*)::int from unnest(array[2, 3, 4, 5, 6, 7]) n where pg_temp.side(pg_temp.d(n)) is not null), 0,
  'Given a job of a tech who left, the owner''s own, an open, a canceled, a passed one and one without a tech, then nothing can be sent');
select is((select array_agg(distinct pg_temp.give(pg_temp.d(n))) from unnest(array[2, 3, 4, 5, 6, 7]) n), array['not_thankable'],
  'Given those same jobs, when the owner sends anyway, then it is refused');
select is(pg_temp.give('00000000-0000-0000-0000-0000000031ff'), 'not_found', 'Given no such job, then not_found');

select is(pg_temp.give(pg_temp.d(1)), 'sent', 'Given one press, then it is sent');
select is(pg_temp.give(pg_temp.d(1), '  '), 'sent', 'Given the same one again, then it is still sent, once');
select is(pg_temp.give(pg_temp.d(1), 'Other words'), 'already_thanked', 'Given other words on the same job, then it is refused');
select is(pg_temp.give(pg_temp.nth(100), '  Side gate and all. Thank you, Ann.  '), 'sent', 'Given own words, then they are sent');
select is((pg_temp.side(pg_temp.nth(100)) #- '{sent,at}'),
  '{"jobs_done": 100, "sent": {"text": "Side gate and all. Thank you, Ann.", "seen_at": null, "by_name": "Olive", "is_mine": true}}'::jsonb,
  'Given a sent one, when the owner reads the job, then it says what was sent, trimmed, and that it is not read');

-- Who can't
reset role;
update identity.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000031a0';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is(pg_temp.give(pg_temp.nth(5)), 'not_found', 'Given a disabled owner, when they send, then not_found');
reset role;
update identity.memberships set active = true where user_id = '00000000-0000-0000-0000-0000000031a0';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a3');
select is(pg_temp.give(pg_temp.nth(5)), 'not_found', 'Given a tech, when they send, then not_found');
select is(pg_temp.side(pg_temp.d(1)), null, 'Given a tech, when they ask for the owner''s side of their own job, then nothing');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031b0');
select is(pg_temp.give(pg_temp.nth(5)), 'not_found', 'Given an owner of another business, when they send, then not_found');
select is(pg_temp.side(pg_temp.nth(100)), null, 'Given an owner of another business, then nothing shows');
select ok(pg_temp.fails_with($q$select * from jobs.thanks$q$, '42501'), 'Given the API''s role, when it reads the table itself, then it is refused');

-- The tech's side
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a1');
select is((jobs.my_thanks() -> 0) - 'id' - 'at' - 'job_number',
  '{"text": "Side gate and all. Thank you, Ann.", "jobs_done": 100, "by_name": "Olive", "job_type_name": "Car lockout"}'::jsonb,
  'Given a thanks, when Ann reads hers, then it has the words, who and the job type, and nothing of the customer');
insert into kept select (jobs.my_thanks() -> 0 ->> 'id')::uuid;
select is(jsonb_array_length(jobs.my_thanks()), 1, 'Given one to Ann and one to Dan, then Ann has only hers');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a3');
select is(jobs.thanks_seen((select id from kept)), false, 'Given Ann''s thanks, when Dan says he got it, then it is not his');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a1');
select is(array[jobs.thanks_seen((select id from kept)), jobs.thanks_seen((select id from kept))], array[true, true],
  'Given Ann says "Got it" twice, then both count');
select is(jobs.my_thanks(), '[]'::jsonb, 'Given she got it, then it is gone from hers');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select isnt(pg_temp.side(pg_temp.nth(100)) #>> '{sent,seen_at}', null, 'Given she got it, then the owner sees it was read');

-- A tech who left; erasing
reset role;
update identity.memberships set active = false where business_id = '00000000-0000-0000-0000-00000000310a' and user_id = '00000000-0000-0000-0000-0000000031a3';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a3');
select is(jobs.my_thanks(), '[]'::jsonb, 'Given a disabled tech, then nothing of the business shows to them');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is(pg_temp.side(pg_temp.d(1)) -> 'sent' ->> 'by_name', 'Olive', 'Given a tech who was disabled, then what was sent still shows to the owner');
select pg_temp.give(pg_temp.nth(50), 'For the customer erase');
reset role;
select jobs.erase_customer_details('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1');
select is((select count(*)::int from jobs.thanks where body is not null), 0, 'Given the customer is erased, then no words about their jobs are kept');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is(pg_temp.side(pg_temp.nth(7)), null, 'Given an erased customer, when the owner opens another of their jobs, then nothing can be sent');
select is(pg_temp.give(pg_temp.nth(7), 'About the door'), 'not_thankable', 'Given an erased customer, when words are sent anyway, then they are refused');
reset role;
select is((select count(*)::int from jobs.thanks where deleted_at is null), 1, 'Given one customer is erased, then a thanks on another''s job stays');
select jobs.erase_member_points('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a3');
select is((select count(*)::int from jobs.thanks where deleted_at is null), 0, 'Given the tech is erased, then what was sent to them is gone');
update identity.memberships set active = true where user_id = '00000000-0000-0000-0000-0000000031a3';
insert into jobs.thanks (business_id, job_id, from_user, to_user, body)
select business_id, id, '00000000-0000-0000-0000-0000000031a0', '00000000-0000-0000-0000-0000000031a1', 'From Olive' from jobs.jobs where id = pg_temp.nth(8);
select jobs.erase_member_points('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a0');
select is((select count(*)::int from jobs.thanks where body is not null), 0, 'Given who sent it is erased, then their words are gone');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is(pg_temp.side(pg_temp.nth(100)), null, 'Given an erased one, then nothing shows and nothing more can be sent');
reset role;
select is((select count(*)::int from audit.log l where l::text ~ 'Side gate and all|customer erase'), 0,
  'Given thanks were sent, read and erased, then the audit log holds none of the words');

select * from finish();
rollback;
