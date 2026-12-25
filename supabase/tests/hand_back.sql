-- B115 acceptance: the tech who holds a job gives it back before arriving.
-- Spec: agent-os/specs/2026-12-15-1025-hand-back
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann and Dan are its techs; Hal is
-- a dispatcher (job.assign); Ivy is office staff who only sees jobs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000001150a0', '+15550115010', now()),
  ('00000000-0000-0000-0000-0000001150a1', '+15550115011', now()),
  ('00000000-0000-0000-0000-0000001150a3', '+15550115013', now()),
  ('00000000-0000-0000-0000-0000001150a5', '+15550115015', now()),
  ('00000000-0000-0000-0000-0000001150a6', '+15550115016', now()),
  ('00000000-0000-0000-0000-0000001150b0', '+15550115020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000001150a0', '+15550115010', 'Olive'),
  ('00000000-0000-0000-0000-0000001150a1', '+15550115011', 'Ann'),
  ('00000000-0000-0000-0000-0000001150a3', '+15550115013', 'Dan'),
  ('00000000-0000-0000-0000-0000001150a5', '+15550115015', 'Hal'),
  ('00000000-0000-0000-0000-0000001150a6', '+15550115016', 'Ivy'),
  ('00000000-0000-0000-0000-0000001150b0', '+15550115020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000011500a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000011500b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000001150ad', '00000000-0000-0000-0000-00000011500a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000001150ae', '00000000-0000-0000-0000-00000011500a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000001150af', '00000000-0000-0000-0000-00000011500a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000001150ac', '00000000-0000-0000-0000-00000011500a', 'office', 'Office'),
  ('00000000-0000-0000-0000-0000001150bd', '00000000-0000-0000-0000-00000011500b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000011500a'::uuid, '00000000-0000-0000-0000-0000001150ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000011500b', '00000000-0000-0000-0000-0000001150bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150af', k
    from unnest(array['job.assign', 'job.view_all']) k
  union all
  select '00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150ac', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150a0', '00000000-0000-0000-0000-0000001150ad', true),
  ('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150a1', '00000000-0000-0000-0000-0000001150ae', true),
  ('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150a3', '00000000-0000-0000-0000-0000001150ae', true),
  ('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150a5', '00000000-0000-0000-0000-0000001150af', true),
  ('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150a6', '00000000-0000-0000-0000-0000001150ac', true),
  ('00000000-0000-0000-0000-00000011500b', '00000000-0000-0000-0000-0000001150b0', '00000000-0000-0000-0000-0000001150bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000001150e1', '00000000-0000-0000-0000-00000011500a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000001150e3', '00000000-0000-0000-0000-00000011500b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000001150f1', '00000000-0000-0000-0000-00000011500a', '+15551112222', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000001150f3', '00000000-0000-0000-0000-00000011500b', '+15553334444', null, null, 1);
-- Jobs c1-c9 in Key Pro, d1 in Bob Locks. All start new.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000001150c' || n)::uuid, '00000000-0000-0000-0000-00000011500a',
         '00000000-0000-0000-0000-0000001150f1', '00000000-0000-0000-0000-0000001150e1',
         '1 Main St, Austin', '00000000-0000-0000-0000-0000001150a0'
    from generate_series(1, 9) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000001150d1', '00000000-0000-0000-0000-00000011500b', '00000000-0000-0000-0000-0000001150f3',
   '00000000-0000-0000-0000-0000001150e3', '9 Elm St', '00000000-0000-0000-0000-0000001150b0');
-- c3 arrived, c4 done, c5 canceled, all Ann's; d1 is Bob's own. B14 rejects a jump.
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000001150a1'
 where id in ('00000000-0000-0000-0000-0000001150c3', '00000000-0000-0000-0000-0000001150c4',
              '00000000-0000-0000-0000-0000001150c5');
update jobs.jobs set status = 'on_the_way'
 where id in ('00000000-0000-0000-0000-0000001150c3', '00000000-0000-0000-0000-0000001150c4');
update jobs.jobs set status = 'arrived'
 where id in ('00000000-0000-0000-0000-0000001150c3', '00000000-0000-0000-0000-0000001150c4');
update jobs.jobs set status = 'done' where id = '00000000-0000-0000-0000-0000001150c4';
update jobs.jobs set status = 'canceled' where id = '00000000-0000-0000-0000-0000001150c5';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000001150b0'
 where id = '00000000-0000-0000-0000-0000001150d1';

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

create function pg_temp.hand_back(job uuid, reason text,
  business uuid default '00000000-0000-0000-0000-00000011500a') returns text language plpgsql as $$
declare
  answer jsonb := pg_temp.try(format('select dispatch.hand_back(%L, %L, %L)', business, job, reason));
begin
  return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
end
$$;

-- The SQLSTATE a statement fails with, or 'ok'.
create function pg_temp.error_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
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

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.job_of(job uuid) returns text language sql security definer as $$
  select status || ' ' || coalesce(tech_id::text, 'no tech') || ' ' || coalesce(accepted_at::text, 'never')
    from jobs.jobs where id = job
$$;
create function pg_temp.answer_of(job uuid, tech uuid) returns text language sql security definer as $$
  select coalesce(answer, 'open') from dispatch.job_offers o where o.job_id = job and o.tech_id = tech
$$;
create function pg_temp.notices(job uuid, person uuid, kind text) returns integer
language sql security definer as $$
  select count(*)::integer from messaging.notifications n
   where n.job_id = job and n.user_id = person and n.category = kind
$$;
create function pg_temp.hand_back_rows(job uuid) returns text language plpgsql security definer as $$
declare
  answer text;
begin
  execute format($q$select string_agg(tech_id || ' ' || reason || ' ' || from_status, ', ' order by created_at)
                      from dispatch.hand_backs where job_id = %L$q$, job) into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate;
end
$$;

create function pg_temp.job(n int) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000001150c' || n)::uuid
$$;

-- c1 came by offer to Ann and Dan; Ann accepted, so Dan's offer is taken. c6 is Ann's by offer.
-- c8 is Dan's. c2 and c7 are Ann's, assigned. c9 is Olive's own ("I'll take it").
select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a0');
select dispatch.send_offers('00000000-0000-0000-0000-00000011500a', pg_temp.job(1),
  array['00000000-0000-0000-0000-0000001150a1', '00000000-0000-0000-0000-0000001150a3']::uuid[], null);
select messaging.notify_offers('00000000-0000-0000-0000-00000011500a', pg_temp.job(1));
select dispatch.send_offers('00000000-0000-0000-0000-00000011500a', pg_temp.job(6),
  array['00000000-0000-0000-0000-0000001150a1']::uuid[], null);
select dispatch.assign_job('00000000-0000-0000-0000-00000011500a', pg_temp.job(2), '00000000-0000-0000-0000-0000001150a1', true);
select dispatch.assign_job('00000000-0000-0000-0000-00000011500a', pg_temp.job(7), '00000000-0000-0000-0000-0000001150a1', true);
select dispatch.assign_job('00000000-0000-0000-0000-00000011500a', pg_temp.job(8), '00000000-0000-0000-0000-0000001150a3', true);
select dispatch.assign_job('00000000-0000-0000-0000-00000011500a', pg_temp.job(9), '00000000-0000-0000-0000-0000001150a0', true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a1');
select dispatch.accept_offer('00000000-0000-0000-0000-00000011500a', pg_temp.job(1));
select dispatch.accept_offer('00000000-0000-0000-0000-00000011500a', pg_temp.job(6));
select jobs.move_status('00000000-0000-0000-0000-00000011500a', pg_temp.job(2), 'on_the_way', null, null, null);

-- Hand back

select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(1), 'Flat tire')), (pg_temp.job_of(pg_temp.job(1)))$$,
  $$values ('handed_back'), ('new no tech never')$$,
  'Given a tech who accepted a job, when they hand it back with a reason, then the job is `new` with no tech'
);

select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(2), 'Vehicle or tool problem: battery')), (pg_temp.job_of(pg_temp.job(2)))$$,
  $$values ('handed_back'), ('new no tech never')$$,
  'Given a tech on the way to their job, when they hand it back with a reason, then the job is `new` with no tech'
);

reset role;
select results_eq(
  $$select from_status, to_status, user_id from jobs.job_events
     where job_id in ('00000000-0000-0000-0000-0000001150c1', '00000000-0000-0000-0000-0000001150c2')
       and to_status = 'new' and from_status is not null
     order by job_id$$,
  $$values ('accepted', 'new', '00000000-0000-0000-0000-0000001150a1'::uuid),
           ('on_the_way', 'new', '00000000-0000-0000-0000-0000001150a1'::uuid)$$,
  'Given a handed-back job, when the job''s history is read, then it has one event from the old status to `new` by that tech'
);

select is(
  pg_temp.hand_back_rows(pg_temp.job(1)),
  '00000000-0000-0000-0000-0000001150a1 Flat tire accepted',
  'Given a handed-back job, when the office reads the hand-backs, then there is one row with the tech, the reason and the old status'
);

select results_eq(
  $$values (pg_temp.error_of($q$update dispatch.hand_backs set reason = 'Changed' where job_id = '00000000-0000-0000-0000-0000001150c1'$q$) not in ('ok', '42P01')),
           (pg_temp.error_of($q$delete from dispatch.hand_backs where job_id = '00000000-0000-0000-0000-0000001150c1'$q$) not in ('ok', '42P01')),
           (pg_temp.error_of($q$truncate dispatch.hand_backs$q$) not in ('ok', '42P01')),
           (pg_temp.hand_back_rows(pg_temp.job(1)) = '00000000-0000-0000-0000-0000001150a1 Flat tire accepted')$$,
  $$values (true), (true), (true), (true)$$,
  'Given a hand-back row, when anyone updates, deletes or truncates it, then the database refuses and the row stays'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a1');
select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(3), 'Flat tire')),
           ((pg_temp.job_of(pg_temp.job(3)) like 'arrived 00000000-0000-0000-0000-0000001150a1 %')::text)$$,
  $$values ('illegal'), ('true')$$,
  'Given a tech who arrived, when they hand the job back, then the answer is illegal and the job is unchanged'
);

select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(4), 'Flat tire')), (pg_temp.hand_back(pg_temp.job(5), 'Flat tire'))$$,
  $$values ('illegal'), ('illegal')$$,
  'Given a done or canceled job, when its tech hands it back, then the answer is illegal'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a1');
select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(6), '')), (pg_temp.hand_back(pg_temp.job(6), '   ')),
           (pg_temp.hand_back(pg_temp.job(6), repeat('x', 301))),
           ((pg_temp.job_of(pg_temp.job(6)) like 'accepted 00000000-0000-0000-0000-0000001150a1 %')::text)$$,
  $$values ('error 22023'), ('error 22023'), ('error 22023'), ('true')$$,
  'Given a reason that is empty, only spaces or over 300 characters, when the tech hands the job back, then the database refuses (22023) and the job is unchanged'
);

-- The offer of a handed-back job

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a1');
select results_eq(
  $$values (pg_temp.answer_of(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a1')),
           (pg_temp.answer_of(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a3')),
           (pg_temp.try($q$select dispatch.accept_offer('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150c1')$q$) ->> 'outcome')$$,
  $$values ('handed_back'), ('taken'), ('not_found')$$,
  'Given a job that came by offer, when its tech hands it back, then their offer reads `handed_back`, the other offers stay, and accepting it again answers not found'
);

reset role;
select is(
  (select count(*)::integer from ledger.entries where job_id in (pg_temp.job(1), pg_temp.job(2)))
    + case when pg_temp.hand_back_rows(pg_temp.job(1)) like '%Flat tire accepted' then 0 else 1 end,
  0,
  'Given a hand-back, when it is saved, then no ledger line is written'
);

-- What the API's work view answers the person for the job, then back to the owner.
create function pg_temp.work_outcome(person uuid, job uuid) returns text language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  answer := pg_temp.try(format('select jobs.work_view(%L, %L)',
                               '00000000-0000-0000-0000-00000011500a', job));
  reset role;
  return coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'));
end
$$;

-- After the hand-back Ann sees nothing of c1 or its customer; c6 (still hers) is the control.
reset role;
select results_eq(
  $$values (pg_temp.seen_by('00000000-0000-0000-0000-0000001150a1', 'select count(*)::text from jobs.jobs where id = ''00000000-0000-0000-0000-0000001150c1''')),
           (pg_temp.seen_by('00000000-0000-0000-0000-0000001150a1', 'select count(*)::text from customers.customers where id = ''00000000-0000-0000-0000-0000001150f1''')),
           (pg_temp.work_outcome('00000000-0000-0000-0000-0000001150a1', pg_temp.job(1))),
           (pg_temp.work_outcome('00000000-0000-0000-0000-0000001150a1', pg_temp.job(6)))$$,
  $$values ('0'), ('0'), ('not_found'), ('found')$$,
  'Given a handed-back job, when its old tech reads it or its customer''s phone and address, then the database shows nothing'
);

-- Owner notice (c1 was handed back by Ann above)

reset role;
select results_eq(
  $$values (pg_temp.notices(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a0', 'job_handed_back')),
           (pg_temp.notices(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a5', 'job_handed_back')),
           (pg_temp.notices(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a1', 'job_handed_back')),
           (pg_temp.notices(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a6', 'job_handed_back'))$$,
  $$values (1), (1), (0), (0)$$,
  'Given a hand-back, when it is saved, then each person with `job.assign` in the business except the tech gets one `job_handed_back` notification for the job'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a0');
select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(9), 'Can''t make it in time')),
           (pg_temp.notices(pg_temp.job(9), '00000000-0000-0000-0000-0000001150a0', 'job_handed_back')::text),
           (pg_temp.notices(pg_temp.job(9), '00000000-0000-0000-0000-0000001150a5', 'job_handed_back')::text)$$,
  $$values ('handed_back'), ('0'), ('1')$$,
  'Given an owner who holds a job, when they hand it back, then the other person with `job.assign` is notified and the owner is not'
);

reset role;
select is(
  (select count(*)::integer from platform.outbox o
     join messaging.notifications n on n.id = (o.payload ->> 'notificationId')::uuid
    where o.name = 'NotificationSaved' and n.job_id = pg_temp.job(1) and n.category = 'job_handed_back'
      and n.user_id = '00000000-0000-0000-0000-0000001150a0'),
  1,
  'Given a `job_handed_back` notification that should push, when it is saved, then one `NotificationSaved` outbox row is written in the same transaction'
);

-- Send again and assign again

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a0');
select results_eq(
  $$values (pg_temp.try($q$select dispatch.send_offers('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150c1', null, null)$q$) ->> 'outcome'),
           (pg_temp.answer_of(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a3')),
           (pg_temp.answer_of(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a1'))$$,
  $$values ('sent'), ('open'), ('handed_back')$$,
  'Given a handed-back job, when the owner sends it to everyone again, then techs whose offers read `taken` get open offers, and the tech who handed it back does not'
);

select results_eq(
  $$values ((select count(*)::integer from jsonb_array_elements(pg_temp.try($q$select messaging.notify_offers('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150c1')$q$) -> 'notifications'))),
           (pg_temp.notices(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a3', 'job_offer')),
           (pg_temp.notices(pg_temp.job(1), '00000000-0000-0000-0000-0000001150a1', 'job_offer'))$$,
  $$values (1), (2), (1)$$,
  'Given that send again, when offers are notified, then the reopened tech gets a new `job_offer` notification and the tech who handed it back gets none'
);

select results_eq(
  $$select a ->> 'outcome', a #>> '{job,status}', a #>> '{job,tech_id}'
      from (select pg_temp.try($q$select dispatch.assign_job('00000000-0000-0000-0000-00000011500a', '00000000-0000-0000-0000-0000001150c2', '00000000-0000-0000-0000-0000001150a1', true)$q$) a) s$$,
  $$values ('assigned', 'accepted', '00000000-0000-0000-0000-0000001150a1')$$,
  'Given a handed-back job, when the owner assigns it straight to a tech (also the one who gave it back), then it is accepted by that tech'
);

-- Permissions

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a3');
select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(6), 'Flat tire')), ((pg_temp.job_of(pg_temp.job(6)) like 'accepted 00000000-0000-0000-0000-0000001150a1 %')::text)$$,
  $$values ('not_found'), ('true')$$,
  'Given a tech, when they hand back another tech''s job in the same business, then the answer is not found and the job is unchanged'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a0');
select is(
  pg_temp.hand_back(pg_temp.job(6), 'Flat tire'),
  'not_found',
  'Given an owner who does not hold the job, when they hand it back, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a1');
select results_eq(
  $$values (pg_temp.hand_back('00000000-0000-0000-0000-0000001150d1', 'Flat tire', '00000000-0000-0000-0000-00000011500b')),
           (pg_temp.hand_back('00000000-0000-0000-0000-0000001150d1', 'Flat tire'))$$,
  $$values ('error 42501'), ('not_found')$$,
  'Given a person in business A, when they hand back a job of business B, then the database refuses or answers not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a6');
select is(
  pg_temp.hand_back(pg_temp.job(7), 'Flat tire'),
  'error 42501',
  'Given a direct call to `dispatch.hand_back` without `job.accept`, when it runs, then the database refuses (42501)'
);

-- Dan gives back c8: Key Pro now has four hand-backs (c1, c2 Ann; c9 Olive; c8 Dan).
select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a3');
select pg_temp.hand_back(pg_temp.job(8), 'Flat tire');
reset role;
select results_eq(
  $$values (pg_temp.seen_by('00000000-0000-0000-0000-0000001150a1', 'select string_agg(distinct tech_id::text, '','') from dispatch.hand_backs')),
           (pg_temp.seen_by('00000000-0000-0000-0000-0000001150a6', 'select count(*)::text from dispatch.hand_backs')),
           (pg_temp.seen_by('00000000-0000-0000-0000-0000001150b0', 'select count(*)::text from dispatch.hand_backs'))$$,
  $$values ('00000000-0000-0000-0000-0000001150a1'),
           ('4'),
           ('0')$$,
  'Given a tech, when they read `dispatch.hand_backs`, then they see only their own rows; an office user with `job.view_all` sees the business''s rows; another business sees none'
);

-- Owner turns the category off, then Ann gives back c7 (last: the setting stays off).
select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a0');
select pg_temp.try($$select messaging.set_setting('00000000-0000-0000-0000-00000011500a', 'job_handed_back', false)$$);
select pg_temp.as_caller('00000000-0000-0000-0000-0000001150a1');
select results_eq(
  $$values (pg_temp.hand_back(pg_temp.job(7), 'Flat tire')),
           (pg_temp.notices(pg_temp.job(7), '00000000-0000-0000-0000-0000001150a0', 'job_handed_back')::text),
           (pg_temp.notices(pg_temp.job(7), '00000000-0000-0000-0000-0000001150a5', 'job_handed_back')::text)$$,
  $$values ('handed_back'), ('0'), ('1')$$,
  'Given an owner who turned `job_handed_back` off, when a tech hands a job back, then the owner gets no notification'
);

-- service_role may update jobs.jobs, but setting jobs.taking_back itself does not let it move a
-- job back to new: only an update that runs as jobs.take_back's owner counts.
create function pg_temp.service_role_takes_back(job uuid) returns text language plpgsql as $$
begin
  reset role;
  execute 'set local role service_role';
  perform pg_catalog.set_config('jobs.taking_back', job::text, true);
  update jobs.jobs set status = 'new', tech_id = null where id = job;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;
reset role;
select results_eq(
  $$values (pg_temp.service_role_takes_back(pg_temp.job(6))),
           ((pg_temp.job_of(pg_temp.job(6)) like 'accepted 00000000-0000-0000-0000-0000001150a1 %')::text)$$,
  $$values ('42501'), ('true')$$,
  'Given service_role, when it sets jobs.taking_back itself and moves a job back to new, then the database refuses (42501)'
);

reset role;
select is(
  (select array_agg(a.attname::text order by a.attname)
     from pg_attribute a
    where a.attrelid = to_regclass('dispatch.hand_backs') and a.attnum > 0 and not a.attisdropped
      and exists (select 1 from audit.columns c
                   where c.table_name = 'dispatch.hand_backs' and c.column_name = a.attname)),
  array['business_id', 'created_at', 'from_status', 'id', 'job_id', 'reason', 'tech_id'],
  'Given the hand-backs table, when its audit is checked, then every column is listed'
);

select is(
  coalesce(has_function_privilege('jovi_api', to_regprocedure('dispatch.hand_back(uuid,uuid,text)'), 'EXECUTE'), false)
    and not coalesce(has_function_privilege('authenticated', to_regprocedure('dispatch.hand_back(uuid,uuid,text)'), 'EXECUTE'), true)
    and to_regprocedure('jobs.take_back(uuid,uuid,text[])') is not null
    and not has_function_privilege('jovi_api', to_regprocedure('jobs.take_back(uuid,uuid,text[])'), 'EXECUTE')
    and to_regprocedure('messaging.notify_hand_back(uuid,uuid,uuid)') is not null
    and not has_function_privilege('jovi_api', to_regprocedure('messaging.notify_hand_back(uuid,uuid,uuid)'), 'EXECUTE'),
  true,
  'Given the hand-back functions, when their grants are checked, then the API role runs only dispatch.hand_back and the jobs and messaging doors are granted to no one'
);

select * from finish();
rollback;
