-- B07 acceptance: owner onboarding. Spec: agent-os/specs/2026-12-13-1900-owner-onboarding
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Fixtures, written as the database owner. Olive and Bob sign up as owners, Nia has no verified
-- phone, Ann is a tech (added to Olive's business below).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000007a0', '15550000710', now()),
  ('00000000-0000-0000-0000-0000000007b0', '+15550000720', now()),
  ('00000000-0000-0000-0000-0000000007c0', '+15550000730', null),
  ('00000000-0000-0000-0000-0000000007a1', '+15550000711', now()),
  ('00000000-0000-0000-0000-0000000007d0', '+15550000740', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000007b0', '+15550000720', 'Bob'),
  ('00000000-0000-0000-0000-0000000007a1', '+15550000711', 'Ann'),
  ('00000000-0000-0000-0000-0000000007d0', '+15550000740', 'Dov');
-- Dov was removed (B36 clears the auth phone; it is set again here to show removal alone blocks).
update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000007d0';
update auth.users set phone = '+15550000740', phone_confirmed_at = now()
 where id = '00000000-0000-0000-0000-0000000007d0';

create temp table pack as select '[
  {"key": "rekey", "name": "Rekey", "icon": "key", "duration_minutes": 60, "price_min_cents": null,
   "price_max_cents": null, "fields": [{"key": "lock_count", "label": "Number of locks", "type": "number", "required": true}]},
  {"key": "car_lockout", "name": "Car lockout", "icon": "car", "duration_minutes": 30,
   "price_min_cents": null, "price_max_cents": null, "fields": []}
]'::jsonb as job_types;
grant select on pack to jovi_api, authenticated;
-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Creating a business

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a0');
create temp table olive_created as
  select identity.create_business('00000000-0000-0000-0000-00000000070a', 'Key Pro', 'America/New_York', 35::smallint) as answer;
reset role;

select results_eq(
  $$select (answer ->> 'outcome'), b.name, b.time_zone, b.default_tech_percent::int
      from olive_created, identity.businesses b where b.id = '00000000-0000-0000-0000-00000000070a'$$,
  $$values ('created', 'Key Pro', 'America/New_York', 35)$$,
  'Given a signed-in person with a verified phone and no business, when they create a business, then it is saved with its name, time zone and default tech percent'
);

select results_eq(
  $$select r.key, m.active, (select count(*)::int from identity.role_permissions rp
                              where rp.role_id = r.id and rp.deleted_at is null)
      from identity.memberships m join identity.roles r on r.id = m.role_id
     where m.business_id = '00000000-0000-0000-0000-00000000070a'
       and m.user_id = '00000000-0000-0000-0000-0000000007a0'$$,
  $$select 'owner', true, (select count(*)::int from identity.permissions)$$,
  'Given a new business, when it is created, then the creator is its active owner and the owner role holds every permission'
);

select set_eq(
  $$select rp.permission_key from identity.role_permissions rp join identity.roles r on r.id = rp.role_id
     where r.business_id = '00000000-0000-0000-0000-00000000070a' and r.key = 'technician'$$,
  array['job.accept', 'job.update_status', 'job.close', 'balance.view_own', 'job.add_own'],
  'Given a new business, when it is created, then it has a technician role with only job.accept, job.update_status, job.close, balance.view_own and job.add_own (B435), not job.create'
);

select is(
  (select phone from identity.users where id = '00000000-0000-0000-0000-0000000007a0'),
  '+15550000710',
  'Given a person with no identity user yet, when they create a business, then their identity user is saved with their verified phone'
);

create temp table counts_before as
  select (select count(*) from identity.businesses) b, (select count(*) from identity.roles) r,
         (select count(*) from identity.memberships) m;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a0');
create temp table olive_again as
  select identity.create_business('00000000-0000-0000-0000-00000000070a', 'Other name', 'Asia/Jerusalem', 50::smallint) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer -> 'business' ->> 'name', answer -> 'business' ->> 'time_zone',
           (select count(*) from identity.businesses) = (select b from counts_before)
             and (select count(*) from identity.roles) = (select r from counts_before)
             and (select count(*) from identity.memberships) = (select m from counts_before)
      from olive_again$$,
  $$values ('existing', 'Key Pro', 'America/New_York', true)$$,
  'Given a business created by this person, when they create it again with the same id, then the answer is the saved business and nothing changes'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007b0');
create temp table bob_taken as
  select identity.create_business('00000000-0000-0000-0000-00000000070a', 'Bob Locks', 'America/Chicago', 35::smallint) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*)::int from identity.businesses) = (select b::int from counts_before),
           (select count(*)::int from identity.memberships) = (select m::int from counts_before),
           (select count(*)::int from identity.roles) = (select r::int from counts_before)
      from bob_taken$$,
  $$values ('id_taken', false, true, true, true)$$,
  'Given a business of another person, when someone creates a business with its id, then the answer is id taken and nothing changes'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007c0');
create temp table nia_tried as
  select identity.create_business('00000000-0000-0000-0000-00000000070c', 'Nia Locks', 'America/Chicago', 35::smallint) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome',
           exists (select 1 from identity.businesses where id = '00000000-0000-0000-0000-00000000070c'),
           exists (select 1 from identity.users where id = '00000000-0000-0000-0000-0000000007c0')
      from nia_tried$$,
  $$values ('phone_not_verified', false, false)$$,
  'Given a person without a verified phone, when they create a business, then the answer is phone not verified and nothing is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007d0');
create temp table dov_tried as
  select identity.create_business('00000000-0000-0000-0000-00000000070d', 'Dov Locks', 'America/Chicago', 35::smallint) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome',
           exists (select 1 from identity.businesses where id = '00000000-0000-0000-0000-00000000070d')
      from dov_tried$$,
  $$values ('phone_not_verified', false)$$,
  'Given a removed person, when they create a business, then the answer is phone not verified and nothing is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a0');
create temp table bad_zone as
  select identity.create_business('00000000-0000-0000-0000-00000000070e', 'Zone Locks', 'america/new_york', 35::smallint) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome',
           exists (select 1 from identity.businesses where id = '00000000-0000-0000-0000-00000000070e')
      from bad_zone$$,
  $$values ('unknown_time_zone', false)$$,
  'Given a time zone name Postgres does not know, when a business is created, then the answer is unknown time zone and nothing is saved'
);

-- Loading the trade pack

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a0');
create temp table olive_types as
  select jobs.load_trade_pack('00000000-0000-0000-0000-00000000070a', 'locksmith', (select job_types from pack)) as answer;
reset role;
select results_eq(
  $$select t.key, t.trade_pack, jsonb_array_length(t.fields)
      from jobs.job_types t where t.business_id = '00000000-0000-0000-0000-00000000070a' order by t.sort$$,
  $$values ('rekey', 'locksmith', 1), ('car_lockout', 'locksmith', 0)$$,
  'Given an owner of a new business, when the locksmith pack is loaded, then the business has its job types with fields'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a0');
select is(
  jsonb_array_length(jobs.load_trade_pack('00000000-0000-0000-0000-00000000070a', 'locksmith', (select job_types from pack))),
  2,
  'Given a business that already has the pack, when it is loaded again, then no job type is added twice'
);
reset role;

-- Ann joins Olive's business as a tech; Bob creates his own business with the pack.
insert into identity.memberships (business_id, user_id, role_id, tech_percent)
  select '00000000-0000-0000-0000-00000000070a', '00000000-0000-0000-0000-0000000007a1', r.id, 35
    from identity.roles r where r.business_id = '00000000-0000-0000-0000-00000000070a' and r.key = 'technician';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000007b0');
select identity.create_business('00000000-0000-0000-0000-00000000070b', 'Bob Locks', 'America/Chicago', 40::smallint);
select jobs.load_trade_pack('00000000-0000-0000-0000-00000000070b', 'locksmith', (select job_types from pack));
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a1');
select throws_ok(
  $$select jobs.load_trade_pack('00000000-0000-0000-0000-00000000070a', 'locksmith', (select job_types from pack))$$,
  '42501', 'only someone who manages the business can load a trade pack',
  'Given a person who can''t manage the business, when they load a pack into it, then the database rejects it'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007b0');
select throws_ok(
  $$select jobs.load_trade_pack('00000000-0000-0000-0000-00000000070a', 'locksmith', (select job_types from pack))$$,
  '42501', 'only someone who manages the business can load a trade pack',
  'Given an owner of another business, when they load a pack into this one, then the database rejects it'
);
reset role;

select is(
  (select array_agg(format('%s %s', f, r) order by 1)
     from (values ('identity.create_business(uuid,text,text,smallint,text)'::regprocedure),
                  ('jobs.load_trade_pack(uuid,text,jsonb)'::regprocedure)) fns(f)
    cross join (values ('jovi_api'), ('authenticated'), ('anon'), ('service_role'), ('public')) roles(r)
    where case when r = 'public' then exists (select 1 from aclexplode(coalesce((select proacl from pg_proc where oid = f), acldefault('f', (select proowner from pg_proc where oid = f)))) a
                                               where a.grantee = 0 and a.privilege_type = 'EXECUTE')
               else has_function_privilege(r, f, 'execute') end),
  array['identity.create_business(uuid,text,text,smallint,text) jovi_api', 'jobs.load_trade_pack(uuid,text,jsonb) jovi_api'],
  'Given the onboarding functions, when their grants are checked, then only the API role can run them'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000007a1","role":"authenticated"}', true);
set local role authenticated;
select results_eq(
  $$select distinct business_id from jobs.job_types$$,
  $$values ('00000000-0000-0000-0000-00000000070a'::uuid)$$,
  'Given a tech of the business, when they read job types, then they see their business''s job types only'
);
reset role;

select is(
  (select count(*)::int from audit.log where table_name = 'jobs.job_types'
      and actor_user_id = '00000000-0000-0000-0000-0000000007a0'),
  2,
  'Given an owner who loads a pack, when the audit log is read, then each new job type has a row naming them'
);

-- Cap on owned businesses (B48). Eve owns 5, Fay owns 4 live and 1 deleted, Gil is a tech in 5.

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000007e0', '+15550000750', now()),
  ('00000000-0000-0000-0000-0000000007f0', '+15550000760', now()),
  ('00000000-0000-0000-0000-0000000007f1', '+15550000770', now());

create function pg_temp.create_many(person uuid, prefix text, how_many int) returns void
language plpgsql as $$
begin
  perform pg_temp.as_caller(person);
  for i in 1..how_many loop
    -- Setup must work, or the cap lines below would pass without testing the cap.
    if identity.create_business((prefix || lpad(i::text, 4, '0'))::uuid, 'Shop ' || i,
                                'America/Chicago', 35::smallint) ->> 'outcome' <> 'created' then
      raise exception 'fixture business % not created', i;
    end if;
  end loop;
  reset role;
end
$$;

select pg_temp.create_many('00000000-0000-0000-0000-0000000007e0', '00000000-0000-0000-0000-0000000e', 5);
select pg_temp.create_many('00000000-0000-0000-0000-0000000007f0', '00000000-0000-0000-0000-0000000f', 5);
update identity.businesses set deleted_at = now() where id = '00000000-0000-0000-0000-0000000f0005';
-- Gil is a tech in each of Eve's 5 businesses.
insert into identity.users (id, phone) values ('00000000-0000-0000-0000-0000000007f1', '+15550000770');
insert into identity.memberships (business_id, user_id, role_id)
select r.business_id, '00000000-0000-0000-0000-0000000007f1', r.id
  from identity.roles r
 where r.key = 'technician' and r.business_id::text like '00000000-0000-0000-0000-0000000e%';

create temp table cap_counts as select
  (select count(*) from identity.businesses) b, (select count(*) from identity.memberships) m,
  (select count(*) from identity.roles) r;
grant select on cap_counts to jovi_api;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007e0');
create temp table eve_sixth as
  select identity.create_business('00000000-0000-0000-0000-0000000e0006', 'Shop 6', 'America/Chicago', 35::smallint) as answer;
create temp table eve_retry as
  select identity.create_business('00000000-0000-0000-0000-0000000e0003', 'Shop 3', 'America/Chicago', 35::smallint) as answer;
reset role;

select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*) from identity.businesses) = (select b from cap_counts),
           (select count(*) from identity.memberships) = (select m from cap_counts),
           (select count(*) from identity.roles) = (select r from cap_counts)
      from eve_sixth$$,
  $$values ('business_limit_reached', false, true, true, true)$$,
  'Given a person who owns 5 live businesses, when they create another, then the answer is business limit reached and nothing is saved'
);

select results_eq(
  $$select answer ->> 'outcome', answer -> 'business' ->> 'id' from eve_retry$$,
  $$values ('existing', '00000000-0000-0000-0000-0000000e0003')$$,
  'Given a person who owns 5 live businesses, when they send the id of one they own again, then the answer is still existing'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007f0');
create temp table fay_fifth as
  select identity.create_business('00000000-0000-0000-0000-0000000f0006', 'Shop 6', 'America/Chicago', 35::smallint) as answer;
reset role;
select is(
  (select answer ->> 'outcome' from fay_fifth), 'created',
  'Given a person who owns 4 live businesses and one deleted, when they create one more, then it is created'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000007f1');
create temp table gil_first as
  select identity.create_business('00000000-0000-0000-0000-0000000f1001', 'Gil Locks', 'America/Chicago', 35::smallint) as answer;
reset role;
select is(
  (select answer ->> 'outcome' from gil_first), 'created',
  'Given a tech in 5 businesses who owns none, when they create a business, then it is created'
);

-- Phone clash: Pam holds +15550000780 on a live identity row; Quin verifies the same number.
-- B132 choice 6: the phone is contact only in V0 and not unique, so Quin's first business is
-- created (was phone_taken, B51) and both keep the number.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000007a3', '+15550000780', now()),
  ('00000000-0000-0000-0000-0000000007a4', '+15550000780', now());
insert into identity.users (id, phone, name) values ('00000000-0000-0000-0000-0000000007a3', '+15550000780', 'Pam');
create temp table phone_counts as select
  (select count(*) from identity.businesses) b, (select count(*) from identity.users) u;
grant select on phone_counts to jovi_api;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000007a4');
create temp table quin_first as
  select identity.create_business('00000000-0000-0000-0000-0000000a4001', 'Quin Keys', 'America/Chicago', 35::smallint) as answer;
reset role;
select results_eq(
  $$select answer ->> 'outcome', answer ? 'business',
           (select count(*) from identity.businesses) = (select b from phone_counts) + 1,
           (select count(*) from identity.users where phone = '+15550000780' and deleted_at is null)
      from quin_first$$,
  $$values ('created', true, true, 2::bigint)$$,
  'Given another live person holds the caller phone, when they create a business, then it is created and both keep the contact phone (B132 choice 6)'
);

select * from finish();
rollback;
