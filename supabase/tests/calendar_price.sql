-- B264 acceptance: each calendar job carries its quoted price and how many techs hold an open
-- offer. Spec: agent-os/specs/2026-12-18-2200-calendar-block-price
-- Names the builder must match: jobs.calendar(business, from_day, days) answers, per job, the keys
-- quoted_price_cents (null when not set) and offered_to (open offers when `offered`, else 0),
-- the jobs.board_row rules (B121). Days are Monday 2031-01-06 in New York.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Olive owns Key Pro (New York). Ann, Dani and Sara are its techs. Bob owns Bob Locks
-- (Chicago), Bo is its tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002640a0', '+15552640010', now()),
  ('00000000-0000-0000-0000-0000002640a1', '+15552640011', now()),
  ('00000000-0000-0000-0000-0000002640a2', '+15552640012', now()),
  ('00000000-0000-0000-0000-0000002640a3', '+15552640013', now()),
  ('00000000-0000-0000-0000-0000002640b0', '+15552640020', now()),
  ('00000000-0000-0000-0000-0000002640b1', '+15552640021', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002640a0', '+15552640010', 'Olive'),
  ('00000000-0000-0000-0000-0000002640a1', '+15552640011', 'Ann'),
  ('00000000-0000-0000-0000-0000002640a2', '+15552640012', 'Dani'),
  ('00000000-0000-0000-0000-0000002640a3', '+15552640013', 'Sara'),
  ('00000000-0000-0000-0000-0000002640b0', '+15552640020', 'Bob'),
  ('00000000-0000-0000-0000-0000002640b1', '+15552640021', 'Bo');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000026400a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000026400b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002640ad', '00000000-0000-0000-0000-00000026400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002640ae', '00000000-0000-0000-0000-00000026400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002640bd', '00000000-0000-0000-0000-00000026400b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002640be', '00000000-0000-0000-0000-00000026400b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000026400a'::uuid, '00000000-0000-0000-0000-0000002640ad'::uuid, key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000026400b', '00000000-0000-0000-0000-0000002640bd', key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000026400a', '00000000-0000-0000-0000-0000002640ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000026400b', '00000000-0000-0000-0000-0000002640be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000026400a', '00000000-0000-0000-0000-0000002640a0', '00000000-0000-0000-0000-0000002640ad', true),
  ('00000000-0000-0000-0000-00000026400a', '00000000-0000-0000-0000-0000002640a1', '00000000-0000-0000-0000-0000002640ae', true),
  ('00000000-0000-0000-0000-00000026400a', '00000000-0000-0000-0000-0000002640a2', '00000000-0000-0000-0000-0000002640ae', true),
  ('00000000-0000-0000-0000-00000026400a', '00000000-0000-0000-0000-0000002640a3', '00000000-0000-0000-0000-0000002640ae', true),
  ('00000000-0000-0000-0000-00000026400b', '00000000-0000-0000-0000-0000002640b0', '00000000-0000-0000-0000-0000002640bd', true),
  ('00000000-0000-0000-0000-00000026400b', '00000000-0000-0000-0000-0000002640b1', '00000000-0000-0000-0000-0000002640be', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000002640e1', '00000000-0000-0000-0000-00000026400a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000002640e2', '00000000-0000-0000-0000-00000026400b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000002640f1', '00000000-0000-0000-0000-00000026400a', '+15552647777', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000002640f2', '00000000-0000-0000-0000-00000026400b', '+15552648888', 'Bea', '9 Elm St', 1);

-- A Key Pro job: short id, status, tech, quoted price, start (Monday in New York).
create function pg_temp.add_job(n text, status text, tech text, quoted integer, scheduled timestamptz)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id, quoted_price_cents)
  values (('00000000-0000-0000-0000-0000002640' || n)::uuid, '00000000-0000-0000-0000-00000026400a',
          '00000000-0000-0000-0000-0000002640f1', '00000000-0000-0000-0000-0000002640e1',
          '1 Main St', '00000000-0000-0000-0000-0000002640a0', '2031-01-01 12:00Z', scheduled, status,
          case when tech is null then null else ('00000000-0000-0000-0000-0000002640' || tech)::uuid end,
          quoted)
$$;
-- An offer on a Key Pro job: short job id, short tech id, answer (null = still open).
create function pg_temp.add_offer(n text, tech text, answer text) returns void language sql as $$
  insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at)
  values ('00000000-0000-0000-0000-00000026400a', ('00000000-0000-0000-0000-0000002640' || n)::uuid,
          ('00000000-0000-0000-0000-0000002640' || tech)::uuid, '00000000-0000-0000-0000-0000002640a0',
          answer, case when answer is null then null else now() end)
$$;

-- c1 new, quoted $120, no offer. c2 offered to Ann and Dani, quoted $95. c3 offered: Ann
-- declined, Dani's offer ended (taken), Sara's still open. c4 accepted by Ann, c5 on the way
-- with Dani, c6 done by Sara. c7 new, no quoted price.
select pg_temp.add_job('c1', 'new', null, 12000, '2031-01-06 15:00Z');
select pg_temp.add_job('c2', 'offered', null, 9500, '2031-01-06 16:00Z');
select pg_temp.add_job('c3', 'offered', null, 9500, '2031-01-06 17:00Z');
select pg_temp.add_job('c4', 'accepted', 'a1', 30000, '2031-01-06 18:00Z');
select pg_temp.add_job('c5', 'accepted', 'a2', 12550, '2031-01-06 19:00Z');
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000002640c5';
select pg_temp.add_job('c6', 'accepted', 'a3', 17500, '2031-01-06 14:00Z');
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000002640c6';
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000002640c6';
update jobs.jobs set status = 'done', amount_cents = 18000, payment_method = 'cash', paid_to = 'tech',
       tech_percent = 40, tech_share_cents = 7200, business_share_cents = 10800,
       closed_at = scheduled_at, closed_by = tech_id
 where id = '00000000-0000-0000-0000-0000002640c6';
select pg_temp.add_job('c7', 'new', null, null, '2031-01-06 20:00Z');
select pg_temp.add_offer('c2', 'a1', null);
select pg_temp.add_offer('c2', 'a2', null);
select pg_temp.add_offer('c3', 'a1', 'declined');
select pg_temp.add_offer('c3', 'a2', 'taken');
select pg_temp.add_offer('c3', 'a3', null);
-- Bob Locks: d1 offered to Bo, quoted $77, the same Monday.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       scheduled_at, status, tech_id, quoted_price_cents) values
  ('00000000-0000-0000-0000-0000002640d1', '00000000-0000-0000-0000-00000026400b', '00000000-0000-0000-0000-0000002640f2',
   '00000000-0000-0000-0000-0000002640e2', '9 Elm St', '00000000-0000-0000-0000-0000002640b0', '2031-01-01 12:00Z',
   '2031-01-06 17:00Z', 'offered', null, 7700);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  ('00000000-0000-0000-0000-00000026400b', '00000000-0000-0000-0000-0000002640d1',
   '00000000-0000-0000-0000-0000002640b1', '00000000-0000-0000-0000-0000002640b0', null, null);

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
-- One job of a calendar answer, by short id.
create function pg_temp.row_of(answer jsonb, n text) returns jsonb language sql as $$
  select r from jsonb_array_elements(answer->'jobs') r where right(r->>'id', 2) = n
$$;
-- A field of a job as json text ("null" when set to null), or "missing" when the key is absent.
create function pg_temp.field(job jsonb, key text) returns text language sql as $$
  select coalesce((job->key)::text, 'missing')
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

select pg_temp.as_caller('00000000-0000-0000-0000-0000002640a0');
insert into answers values
  ('olive', jobs.calendar('00000000-0000-0000-0000-00000026400a', '2031-01-06', 1));
reset role;

select is(
  (select pg_temp.field(pg_temp.row_of(answer, 'c1'), 'quoted_price_cents') || '|'
          || pg_temp.field(pg_temp.row_of(answer, 'c1'), 'offered_to') from answers where name = 'olive'),
  '12000|0',
  'Given a `new` job quoted $120, when the owner asks the calendar, then the job reads quotedPriceCents 12000 and offeredTo 0'
);
select is(
  (select pg_temp.field(pg_temp.row_of(answer, 'c2'), 'offered_to') from answers where name = 'olive'),
  '2',
  'Given an `offered` job with 2 open offers, when the owner asks the calendar, then the job reads offeredTo 2'
);
select is(
  (select pg_temp.field(pg_temp.row_of(answer, 'c3'), 'offered_to') from answers where name = 'olive'),
  '1',
  'Given an `offered` job whose offers were declined or ended but one, when the calendar is asked, then offeredTo counts only the open offer (1)'
);
select is(
  (select string_agg(pg_temp.field(pg_temp.row_of(answer, n), 'offered_to'), ',' order by n)
     from answers, unnest(array['c4', 'c5', 'c6']) n where name = 'olive'),
  '0,0,0',
  'Given an `accepted`, `on_the_way` or `done` job, when the calendar is asked, then offeredTo is 0'
);
select is(
  (select pg_temp.field(pg_temp.row_of(answer, 'c7'), 'quoted_price_cents') from answers where name = 'olive'),
  'null',
  'Given a job with no quoted price, when the calendar is asked, then quotedPriceCents is null'
);
select is(
  (select string_agg(distinct keys, ' / ')
     from answers, jsonb_array_elements(answer->'jobs') r,
          lateral (select string_agg(k, ',' order by k) keys from jsonb_object_keys(r) k) x
    where name = 'olive'),
  'address,customer_name,id,job_type,late_since,minutes,number,offered_to,planned_start,quoted_price_cents,start,status,tech_id,tech_phone,urgent',
  'Given the calendar answer, when it is read, then each job carries only the fields of the block: no customer phone, customer id or paid amount (customer name, late and tech phone: B502; planned start: B626; number: B883)'
);
select is(
  (select (answer->'jobs')::text ~* 'customer_id|customer_phone|amount|15552647777|18000'
     from answers where name = 'olive'),
  false,
  'and no job carries the customer''s phone or the paid amount'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000002640a1');
select ok(
  pg_temp.fails_with($$select jobs.calendar('00000000-0000-0000-0000-00000026400a', '2031-01-06', 1)$$, '42501'),
  'Given a person without `job.view_all` (a tech), when they ask the calendar, then the database refuses (42501) and no price or offer count is read'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000002640b0');
select ok(
  pg_temp.fails_with($$select jobs.calendar('00000000-0000-0000-0000-00000026400a', '2031-01-06', 1)$$, '42501'),
  'Given a member of business B, when they ask the calendar of business A with A''s id, then the database refuses and no price is read'
);
reset role;

select is(
  (select (answer::text ~* '2640d1|7700|9 Elm St')::text || '|'
          || (select count(*) from jsonb_array_elements(answer->'jobs'))::text
     from answers where name = 'olive'),
  'false|7',
  'Given business A''s calendar, when it is read, then no job, price or offer count of business B is in it'
);
select * from finish();
rollback;
