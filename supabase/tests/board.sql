-- B20 acceptance: the owner's board by the business time zone. Spec: agent-os/specs/2026-12-14-1720-owner-board
-- The API calls jobs.board as the role jovi_api, with the caller's token claims set.
-- jobs.board_at takes the moment, so day edges test without a clock.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Olive owns Key Pro (New York). Ann and Dan are its techs. Bob owns Bob Locks (Chicago).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', now()),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', now()),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', now()),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', 'Olive'),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', 'Ann'),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', 'Dan'),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000400a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000400b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000040ad', '00000000-0000-0000-0000-00000000400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000040ae', '00000000-0000-0000-0000-00000000400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000040bd', '00000000-0000-0000-0000-00000000400b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000400a'::uuid, '00000000-0000-0000-0000-0000000040ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a0', '00000000-0000-0000-0000-0000000040ad', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040b0', '00000000-0000-0000-0000-0000000040bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000040e1', '00000000-0000-0000-0000-00000000400a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000040e3', '00000000-0000-0000-0000-00000000400b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-00000000400a', '+15551114444', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000040f3', '00000000-0000-0000-0000-00000000400b', '+15553336666', null, null, 1);

-- The board is read at 2026-12-14 12:00 New York (17:00 UTC). Key Pro jobs:
-- d1 new, made 10:00 NY; d2 offered to Ann and Dan; d3 Ann on the way; d4 scheduled 15:00 NY
-- today; d5 scheduled tomorrow; d6 done 09:00 NY today, $180; d7 canceled 11:00 NY today;
-- d8 done 23:30 NY yesterday, $90; d9 deleted (new); da scheduled 11:00 NY today, not taken
-- (its time has come); de done 10:30 NY today, $50; df done today, $999, then deleted.
-- Bob Locks: db new.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, scheduled_at)
  select ('00000000-0000-0000-0000-0000000040' || n)::uuid, '00000000-0000-0000-0000-00000000400a',
         '00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-0000000040e1',
         '1 Main St', '00000000-0000-0000-0000-0000000040a0', '2026-12-14 15:00Z', s
    from (values ('d1', null::timestamptz), ('d2', null), ('d3', null), ('d4', '2026-12-14 20:00Z'),
                 ('d5', '2026-12-15 15:00Z'), ('d6', null), ('d7', null), ('d8', null), ('d9', null),
                 ('da', '2026-12-14 16:00Z'), ('de', null), ('df', null)) v(n, s);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at) values
  ('00000000-0000-0000-0000-0000000040db', '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040f3',
   '00000000-0000-0000-0000-0000000040e3', '9 Elm St', '00000000-0000-0000-0000-0000000040b0', '2026-12-14 15:00Z');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000040d2';
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040d2', '00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-0000000040a0'),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040d2', '00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-0000000040a0');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040a1'
 where id in ('00000000-0000-0000-0000-0000000040d3', '00000000-0000-0000-0000-0000000040d6',
              '00000000-0000-0000-0000-0000000040d8');
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000040d3';
update jobs.jobs set status_changed_at = '2026-12-14 16:48Z' where id = '00000000-0000-0000-0000-0000000040d3';
update jobs.jobs set status = 'canceled', closed_at = '2026-12-14 16:00Z',
       closed_by = '00000000-0000-0000-0000-0000000040a0', cancel_reason = 'Customer called off'
 where id = '00000000-0000-0000-0000-0000000040d7';
update jobs.jobs set status = 'on_the_way' where id in ('00000000-0000-0000-0000-0000000040d6', '00000000-0000-0000-0000-0000000040d8');
update jobs.jobs set status = 'arrived' where id in ('00000000-0000-0000-0000-0000000040d6', '00000000-0000-0000-0000-0000000040d8');
update jobs.jobs set status = 'done', amount_cents = 18000, payment_method = 'cash', paid_to = 'tech',
       tech_percent = 40, tech_share_cents = 7200, business_share_cents = 10800,
       closed_at = '2026-12-14 14:00Z', closed_by = '00000000-0000-0000-0000-0000000040a1'
 where id = '00000000-0000-0000-0000-0000000040d6';
update jobs.jobs set status = 'done', amount_cents = 9000, payment_method = 'card', paid_to = 'business',
       tech_percent = 40, tech_share_cents = 3600, business_share_cents = 5400,
       closed_at = '2026-12-14 04:30Z', closed_by = '00000000-0000-0000-0000-0000000040a1'
 where id = '00000000-0000-0000-0000-0000000040d8';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040a3'
 where id in ('00000000-0000-0000-0000-0000000040de', '00000000-0000-0000-0000-0000000040df');
update jobs.jobs set status = 'on_the_way' where id in ('00000000-0000-0000-0000-0000000040de', '00000000-0000-0000-0000-0000000040df');
update jobs.jobs set status = 'arrived' where id in ('00000000-0000-0000-0000-0000000040de', '00000000-0000-0000-0000-0000000040df');
update jobs.jobs set status = 'done', amount_cents = case id when '00000000-0000-0000-0000-0000000040de' then 5000 else 99900 end,
       payment_method = 'cash', paid_to = 'tech', tech_percent = 40,
       tech_share_cents = case id when '00000000-0000-0000-0000-0000000040de' then 2000 else 39960 end,
       business_share_cents = case id when '00000000-0000-0000-0000-0000000040de' then 3000 else 59940 end,
       closed_at = '2026-12-14 15:30Z', closed_by = '00000000-0000-0000-0000-0000000040a3'
 where id in ('00000000-0000-0000-0000-0000000040de', '00000000-0000-0000-0000-0000000040df');
update jobs.jobs set deleted_at = now()
 where id in ('00000000-0000-0000-0000-0000000040d9', '00000000-0000-0000-0000-0000000040df');
grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- Ids of one list, sorted, short (last two hex digits).
create function pg_temp.ids(board jsonb, list text) returns text language sql as $$
  select coalesce(string_agg(right(r->>'id', 2), ',' order by right(r->>'id', 2)), '')
    from jsonb_array_elements(board->list) r
$$;

-- As the database owner (board_at is granted to no one): noon in New York.
create temp table b as
  select jobs.board_at('00000000-0000-0000-0000-00000000400a', '2026-12-14 17:00Z') as board;

select is((select board->>'time_zone' from b), 'America/New_York', 'the board carries the business time zone');
select is((select board->>'day' from b), '2026-12-14', 'the day is the business day');
select is((select pg_temp.ids(board, 'open_now') from b), 'd1,d2,d3,da',
  'open now: not taken yet or taken and not closed, whose time has come');
select is((select pg_temp.ids(board, 'today') from b), 'd4', 'later today, not closed, is under today');
select is((select pg_temp.ids(board, 'closed') from b), 'd6,d7,de',
  'closed today in the business zone, not 23:30 yesterday, not deleted');
select is((select (board->>'revenue_cents')::bigint from b), 23000::bigint,
  'revenue is the sum of jobs done today, deleted ones left out');
select is((select r->>'offered_to' from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d2'),
  '2', 'an offered job says how many techs hold its offer');
select is((select r->>'tech_name' from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d3'),
  'Ann', 'a taken job carries its tech name');
select is((select (r->>'tech_id')::uuid from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d3'),
  '00000000-0000-0000-0000-0000000040a1'::uuid, 'a taken job carries its tech id (B149: the board marks unavailable techs)');
select is((select r->'tech_id' from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d1'),
  'null'::jsonb, 'a job no one took has a null tech id');
select is((select (r->>'since')::timestamptz from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d3'),
  '2026-12-14 16:48Z'::timestamptz, 'a taken job is timed from its last move');
select is((select (r->>'since')::timestamptz from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d1'),
  '2026-12-14 15:00Z'::timestamptz, 'a job not taken is timed from when it was made');
select is((select r->'amount_cents' from b, jsonb_array_elements(board->'closed') r where r->>'id' like '%d6'),
  '18000'::jsonb, 'a done job carries its amount');
select is((select r->'amount_cents' from b, jsonb_array_elements(board->'closed') r where r->>'id' like '%d7'),
  'null'::jsonb, 'a canceled job carries no amount');
select is((select r->'job_type' from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d1'),
  '{"name": "Car lockout", "icon": "car"}'::jsonb, 'a row carries its job type name and icon');
select ok((select not (r ? 'address') and not (r ? 'customer_id') from b, jsonb_array_elements(board->'open_now') r where r->>'id' like '%d1'),
  'a row carries no address or customer');

-- Just after midnight New York (05:10 UTC on the 15th): yesterday's closes are gone, d5 is later today.
select is(pg_temp.ids(jobs.board_at('00000000-0000-0000-0000-00000000400a', '2026-12-15 05:10Z'), 'closed'), '',
  'after midnight in the business zone nothing closed yesterday shows');
select is(pg_temp.ids(jobs.board_at('00000000-0000-0000-0000-00000000400a', '2026-12-15 05:10Z'), 'today'), 'd5',
  'a job scheduled later on the new day is under today');
-- 05:10 UTC on the 14th is 00:10 in New York: d8 closed 40 minutes ago, yesterday.
select ok(pg_temp.ids(jobs.board_at('00000000-0000-0000-0000-00000000400a', '2026-12-14 05:10Z'), 'closed') not like '%d8%',
  'just after midnight in the business zone, a close at 23:30 yesterday is gone though UTC says the same day');
-- At 04:00 UTC on the 14th it is still the 13th in New York: d8 (23:30 NY on the 13th) is closed today.
select is(pg_temp.ids(jobs.board_at('00000000-0000-0000-0000-00000000400a', '2026-12-14 04:45Z'), 'closed'), 'd8',
  'the day follows the business zone, not UTC');

-- Through the granted door, as the API.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select is(pg_temp.ids(jobs.board('00000000-0000-0000-0000-00000000400a'), 'open_now') <> '', true,
  'the owner reads the board through jobs.board');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select ok(pg_temp.fails_with($$select jobs.board('00000000-0000-0000-0000-00000000400a')$$, '42501'),
  'a tech without job.view_all is refused');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040b0');
select ok(pg_temp.fails_with($$select jobs.board('00000000-0000-0000-0000-00000000400a')$$, '42501'),
  'the owner of another business is refused');


-- Stale token: the live check refuses once the owner is disabled or loses job.view_all.
reset role;
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000400a' and user_id = '00000000-0000-0000-0000-0000000040a0';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select ok(pg_temp.fails_with($$select jobs.board('00000000-0000-0000-0000-00000000400a')$$, '42501'),
  'a disabled owner is refused');
reset role;
update identity.memberships set active = true
 where business_id = '00000000-0000-0000-0000-00000000400a' and user_id = '00000000-0000-0000-0000-0000000040a0';
update identity.role_permissions set deleted_at = now()
 where role_id = '00000000-0000-0000-0000-0000000040ad' and permission_key = 'job.view_all';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select ok(pg_temp.fails_with($$select jobs.board('00000000-0000-0000-0000-00000000400a')$$, '42501'),
  'an owner whose role lost job.view_all is refused');

-- A deleted person's name no longer shows.
reset role;
update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000040a1';
select is(identity.member_name('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a1'), null,
  'a deleted person has no name on the board');

select * from finish();
rollback;
