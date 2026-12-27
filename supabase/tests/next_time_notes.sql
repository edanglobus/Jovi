-- B866 acceptance: a note for next time. Spec: agent-os/specs/2026-12-27-1425-note-for-next-time
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (disabled) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000030a0', '+15550003010', now()),
  ('00000000-0000-0000-0000-0000000030a1', '+15550003011', now()),
  ('00000000-0000-0000-0000-0000000030a3', '+15550003013', now()),
  ('00000000-0000-0000-0000-0000000030a4', '+15550003014', now()),
  ('00000000-0000-0000-0000-0000000030b0', '+15550003020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000030a0', '+15550003010', 'Olive'),
  ('00000000-0000-0000-0000-0000000030a1', '+15550003011', 'Ann'),
  ('00000000-0000-0000-0000-0000000030a3', '+15550003013', 'Dan'),
  ('00000000-0000-0000-0000-0000000030a4', '+15550003014', 'Eve'),
  ('00000000-0000-0000-0000-0000000030b0', '+15550003020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000300a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000300b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000030ad', '00000000-0000-0000-0000-00000000300a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000030ae', '00000000-0000-0000-0000-00000000300a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000030bd', '00000000-0000-0000-0000-00000000300b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000300a'::uuid, '00000000-0000-0000-0000-0000000030ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a0', '00000000-0000-0000-0000-0000000030ad', true),
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a1', '00000000-0000-0000-0000-0000000030ae', true),
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a3', '00000000-0000-0000-0000-0000000030ae', true),
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a4', '00000000-0000-0000-0000-0000000030ae', false),
  ('00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030b0', '00000000-0000-0000-0000-0000000030bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000030e1', '00000000-0000-0000-0000-00000000300a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000030e3', '00000000-0000-0000-0000-00000000300b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-00000000300a', '+15551113333', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000030f3', '00000000-0000-0000-0000-00000000300b', '+15553335555', null, null, 1);
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030ae', 'job.create') on conflict do nothing;
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000030f2', '00000000-0000-0000-0000-00000000300a', '+15551114444', 'Dora', '1 Main St', 1);
-- Carla (f1) at 1 Main St: c1 and c2 are done by Ann, c3 is Dan's next visit, c4 the owner's with no
-- tech, c5 one Dan added himself, c6 offered to Dan but not taken. c7 is Carla's at another address,
-- c8 Dora's at the same address, c9 a copy of another business's job, done by Ann.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents) values
  ('00000000-0000-0000-0000-0000000030c1', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a0', 'done', '00000000-0000-0000-0000-0000000030a1', now() - interval '9 days', '00000000-0000-0000-0000-0000000030a1', 10000, 'cash', 'tech', 40, 4000, 6000),
  ('00000000-0000-0000-0000-0000000030c2', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 main  st, Austin ', '00000000-0000-0000-0000-0000000030a0', 'done', '00000000-0000-0000-0000-0000000030a1', now() - interval '2 days', '00000000-0000-0000-0000-0000000030a1', 10000, 'cash', 'tech', 40, 4000, 6000),
  ('00000000-0000-0000-0000-0000000030c3', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a0', 'accepted', '00000000-0000-0000-0000-0000000030a3', null, null, null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000030c4', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a0', 'new', null, null, null, null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000030c5', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a3', 'accepted', '00000000-0000-0000-0000-0000000030a3', null, null, null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000030c7', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '7 Pine Rd, Austin', '00000000-0000-0000-0000-0000000030a0', 'accepted', '00000000-0000-0000-0000-0000000030a3', null, null, null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000030c8', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f2', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a0', 'accepted', '00000000-0000-0000-0000-0000000030a3', null, null, null, null, null, null, null, null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status) values
  ('00000000-0000-0000-0000-0000000030c6', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a0', 'offered');
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c6', '00000000-0000-0000-0000-0000000030a3', '00000000-0000-0000-0000-0000000030a0');
-- Only a real pass makes a copy (`jobs.guard_copy`), and closes it.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, is_copy, number, duration_minutes) values
  ('00000000-0000-0000-0000-0000000030c9', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000030a0', 'done', '00000000-0000-0000-0000-0000000030a1', now(), '00000000-0000-0000-0000-0000000030a1', 10000, 'cash', 'tech', 40, 4000, 6000, true, 1099, 30);
set local session_replication_role = origin;
insert into jobs.tech_adds (business_id, job_id, added_by, customer_name) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c5', '00000000-0000-0000-0000-0000000030a3', 'Carla');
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


create function pg_temp.note(job uuid) returns jsonb language sql as $$
  select jobs.next_time_note('00000000-0000-0000-0000-00000000300a', note.job)
$$;
create function pg_temp.leave(job uuid, body text) returns void language sql as $$
  select jobs.leave_next_time_note('00000000-0000-0000-0000-00000000300a', leave.job, leave.body)
$$;

-- Writing
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c3'), null, 'Given no note was left, when the next job is read, then there is none');
select pg_temp.leave('00000000-0000-0000-0000-0000000030c1', 'Old: ring twice');
select pg_temp.leave('00000000-0000-0000-0000-0000000030c2', '  Side gate sticks, lift it.  ');
select ok(pg_temp.fails_with($q$select pg_temp.leave('00000000-0000-0000-0000-0000000030c2', 'Again')$q$, '23505'),
  'Given a job with a note, when another is left on it, then it is refused: one per job');
select ok(pg_temp.fails_with($q$select pg_temp.leave('00000000-0000-0000-0000-0000000030c3', 'Hi')$q$, '42501'),
  'Given a job that is not closed, when a note is left on it, then it is refused');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a3');
select ok(pg_temp.fails_with($q$select pg_temp.leave('00000000-0000-0000-0000-0000000030c1', 'Hi')$q$, '42501'),
  'Given a job another tech closed, when Dan leaves a note on it, then it is refused');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select pg_temp.leave('00000000-0000-0000-0000-0000000030c9', 'Key under the mat');
reset role;
select is((select count(*)::int from jobs.next_time_notes where job_id = '00000000-0000-0000-0000-0000000030c9'), 0,
  'Given a copy of another business''s job, when a note is left on it, then nothing is saved: nobody could read or erase it');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a3');

-- Reading
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c3') - 'id' - 'at',
  '{"text": "Side gate sticks, lift it.", "by_name": "Ann", "is_mine": false}'::jsonb,
  'Given two notes at this address, when the next tech opens the job, then the newest shows with who wrote it');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c7'), null, 'Given the same customer at another address, then no note shows');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c8'), null, 'Given another customer at the same address, then no note shows');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c4'), null, 'Given a job that is not his, when Dan asks, then no note shows');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c6'), null, 'Given an offer Dan has not accepted, then no note shows');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c5'), null,
  'Given a job Dan added himself, then no note of another shows: it would tell that the business knows this customer');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c3'), null, 'Given Ann, who wrote it, when Dan''s job is asked for, then no note shows');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a0');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c4') ->> 'text', 'Side gate sticks, lift it.',
  'Given the owner, when an open job without a tech is read, then the note shows');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a4');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c3'), null, 'Given a disabled member, then no note shows');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030b0');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c3'), null, 'Given an owner of another business, then no note shows');
select ok(pg_temp.fails_with($q$select * from jobs.next_time_notes$q$, '42501'),
  'Given the API''s role, when it reads the table itself, then it is refused');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c1'), null, 'Given a tech''s own job that is closed, then no note shows any more');

-- Removing
reset role;
create temp table ids as select n.id, n.job_id from jobs.next_time_notes n;
grant select on ids to jovi_api;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a3');
select is(jobs.remove_next_time_note('00000000-0000-0000-0000-00000000300a', (select id from ids where job_id = '00000000-0000-0000-0000-0000000030c2')), false,
  'Given Dan, who did not write it, when he removes it, then he can''t');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select is(jobs.remove_next_time_note('00000000-0000-0000-0000-00000000300a', (select id from ids where job_id = '00000000-0000-0000-0000-0000000030c2')), true,
  'Given Ann, who wrote it, when she removes it, then it is gone');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a3');
select is(pg_temp.note('00000000-0000-0000-0000-0000000030c3') ->> 'text', 'Old: ring twice',
  'Given the newest note was removed, then the one before it shows');
reset role;
select is((select body from jobs.next_time_notes where job_id = '00000000-0000-0000-0000-0000000030c2'), null,
  'Given a removed note, then its text is wiped');

-- Erasing the customer, and the audit log
select jobs.erase_customer_details('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1');
select is((select count(*)::int from jobs.next_time_notes where body is not null), 0,
  'Given the customer is erased, then no note of theirs keeps its text');
select is((select count(*)::int from audit.log l where l::text ~ 'gate sticks|ring twice'), 0,
  'Given notes were written, removed and erased, then the audit log holds none of their text');

select * from finish();
rollback;
