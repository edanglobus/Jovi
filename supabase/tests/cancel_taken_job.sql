-- B108 acceptance: owner cancels a job a tech already took. Spec: agent-os/specs/2026-12-15-1700-cancel-taken-job
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Ids: Key Pro people and jobs end in 0001080000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000108' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dan() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.cal() returns uuid language sql immutable as $$ select pg_temp.id('0000a5') $$;
create function pg_temp.tia() returns uuid language sql immutable as $$ select pg_temp.id('0000a6') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0000a7') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan, Tia (quiet hours now)
-- and Sam (job_changed off) are its techs; Cal holds only job.cancel. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15551082010', now()),
  (pg_temp.ann(), '+15551082011', now()),
  (pg_temp.dan(), '+15551082013', now()),
  (pg_temp.cal(), '+15551082015', now()),
  (pg_temp.tia(), '+15551082016', now()),
  (pg_temp.sam(), '+15551082017', now()),
  (pg_temp.bob(), '+15551082020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15551082010', 'Olive'),
  (pg_temp.ann(), '+15551082011', 'Ann'),
  (pg_temp.dan(), '+15551082013', 'Dan'),
  (pg_temp.cal(), '+15551082015', 'Cal'),
  (pg_temp.tia(), '+15551082016', 'Tia'),
  (pg_temp.sam(), '+15551082017', 'Sam'),
  (pg_temp.bob(), '+15551082020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000af'), pg_temp.key_pro(), 'canceler', 'Canceler'),
  (pg_temp.id('0000bd'), pg_temp.bob_locks(), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('0000ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.key_pro(), pg_temp.id('0000af'), 'job.cancel';
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.dan(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.tia(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.cal(), pg_temp.id('0000af'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15551112222', 'Carla', '1 Main St', 12);

-- Key Pro jobs, written straight in their state.
-- c1 accepted (Ann) | c2 on the way (Ann) | c3 arrived (Ann) | c4 accepted (Tia) | c5 urgent,
-- accepted (Tia) | c6 accepted (Sam) | c7 accepted by Olive ("I'll take it") | c8 taken by Ann,
-- closed as customer canceled | c9 done (Ann, with money) | ca new | cb offered (Dan open) |
-- cc accepted (Ann), never canceled
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       cancel_reason, closed_at, closed_by, created_by, updated_at)
  select pg_temp.job(j.n), pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'),
         j.status, j.tech, '1 Main St, Austin', j.urgent, j.reason,
         case when j.reason is not null then now() end,
         case when j.reason is not null then j.tech end,
         pg_temp.olive(), '2026-01-01T00:00:00Z'
    from (values
      ('c1', 'accepted', pg_temp.ann(), false, null::text),
      ('c2', 'on_the_way', pg_temp.ann(), false, null),
      ('c3', 'arrived', pg_temp.ann(), false, null),
      ('c4', 'accepted', pg_temp.tia(), false, null),
      ('c5', 'accepted', pg_temp.tia(), true, null),
      ('c6', 'accepted', pg_temp.sam(), false, null),
      ('c7', 'accepted', pg_temp.olive(), false, null),
      ('c8', 'canceled', pg_temp.ann(), false, 'Customer left'),
      ('ca', 'new', null, false, null),
      ('cb', 'offered', null, false, null),
      ('cc', 'accepted', pg_temp.ann(), false, null)
    ) as j (n, status, tech, urgent, reason);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by, created_by)
  values (pg_temp.job('c9'), pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'done',
          pg_temp.ann(), '1 Main St, Austin', 20000, 'cash', 'tech', 40, 8000, 12000, now(),
          pg_temp.ann(), pg_temp.olive());
insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
  values (pg_temp.key_pro(), pg_temp.ann(), pg_temp.job('c9'), 'job', -12000);
-- c1 went out to Ann, Dan and Tia: Ann took it, Dan's offer answers taken, Tia declined.
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.ann(), pg_temp.olive(), 'accepted', now()),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.dan(), pg_temp.olive(), 'taken', now()),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.tia(), pg_temp.olive(), 'declined', now()),
  (pg_temp.key_pro(), pg_temp.job('cb'), pg_temp.dan(), pg_temp.olive(), null, null);
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.key_pro(), pg_temp.sam(), 'job_changed', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.key_pro(), pg_temp.tia(),
   ((now() at time zone 'America/New_York') - interval '1 hour')::time,
   ((now() at time zone 'America/New_York') + interval '1 hour')::time);
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The person cancels the job under the business; a failure answers {error: sqlstate}.
create function pg_temp.cancel(person uuid, business uuid, n text, reason text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    answer := jobs.cancel_job(business, pg_temp.job(n), reason);
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- Reads as the database owner.
create function pg_temp.row_of(n text) returns jobs.jobs language sql as $$
  select * from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.offer_answer(n text, tech uuid) returns text language sql as $$
  select answer from dispatch.job_offers where job_id = pg_temp.job(n) and tech_id = tech
$$;
create function pg_temp.notes(n text) returns integer language sql as $$
  select count(*)::integer from messaging.notifications where job_id = pg_temp.job(n)
$$;
create function pg_temp.notes_for(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and user_id = person and category = 'job_changed'
$$;
create function pg_temp.pushes(n text) returns integer language sql as $$
  select count(*)::integer from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(n)::text
$$;
create function pg_temp.cancel_events(n text) returns integer language sql as $$
  select count(*)::integer from jobs.job_events where job_id = pg_temp.job(n) and to_status = 'canceled'
$$;
create function pg_temp.balance(tech uuid) returns bigint language sql as $$
  select coalesce(sum(cents), 0)::bigint from ledger.entries
   where business_id = pg_temp.key_pro() and tech_id = tech
$$;

-- Olive cancels the taken jobs. Each answer is kept by name.
create temp table answers (name text primary key, answer jsonb);
create temp table ann_balance_before as select pg_temp.balance(pg_temp.ann()) as cents;
insert into answers values
  ('c1', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c1', '  Customer found keys ')),
  ('c2', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c2', 'Duplicate')),
  ('c3', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c3', 'Wrong address')),
  ('c4', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c4', 'Customer called')),
  ('c5', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c5', 'Customer called')),
  ('c6', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c6', 'Customer called')),
  ('c7', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c7', 'Customer called')),
  ('c8', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c8', 'Owner says no')),
  ('c9', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c9', 'Too late')),
  ('ca', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'ca', 'Duplicate')),
  ('cb', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'cb', 'Duplicate'));
create function pg_temp.answer(n text) returns jsonb language sql as $$
  select answer from answers where name = n
$$;

-- Database

select results_eq(
  $$select a.name, a.answer ->> 'outcome', a.answer -> 'job' ->> 'status', j.status, j.cancel_reason,
           j.closed_at is not null, j.closed_by, j.tech_id,
           (select count(*)::integer from jobs.job_events e
             where e.job_id = j.id and e.to_status = 'canceled' and e.from_status = f.status
               and e.user_id = pg_temp.olive())
      from answers a
      join (values ('c1', 'accepted'), ('c2', 'on_the_way'), ('c3', 'arrived')) f (name, status) on f.name = a.name
      join jobs.jobs j on j.id = pg_temp.job(a.name)
     order by a.name$$,
  $$values ('c1', 'canceled', 'canceled', 'canceled', 'Customer found keys', true, pg_temp.olive(), pg_temp.ann(), 1),
           ('c2', 'canceled', 'canceled', 'canceled', 'Duplicate', true, pg_temp.olive(), pg_temp.ann(), 1),
           ('c3', 'canceled', 'canceled', 'canceled', 'Wrong address', true, pg_temp.olive(), pg_temp.ann(), 1)$$,
  'Given an accepted, an on the way and an arrived job, when the owner cancels each with a reason, then each is `canceled` with the trimmed reason, `closed_at` and `closed_by`, its `tech_id` stays, and one status event names the move and the owner'
);

select results_eq(
  $$values (pg_temp.offer_answer('c1', pg_temp.ann())), (pg_temp.offer_answer('c1', pg_temp.dan())),
           (pg_temp.offer_answer('c1', pg_temp.tia()))$$,
  $$values ('canceled'), ('taken'), ('declined')$$,
  'Given a taken job, when the owner cancels it, then its tech''s accepted offer answers `canceled` and the other techs'' `taken` and `declined` offers stay as they were'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table ann_accept_again as
  select dispatch.accept_offer(pg_temp.key_pro(), pg_temp.job('c1')) ->> 'outcome' as outcome;
reset role;
select is((select outcome from ann_accept_again), 'not_found',
  'Given a taken job canceled by the owner, when its tech accepts the offer again, then the answer is not found'
);

select results_eq(
  $$select j.amount_cents, j.tech_share_cents, j.business_share_cents,
           (select count(*)::integer from ledger.entries e where e.job_id = j.id),
           pg_temp.balance(pg_temp.ann()) = (select cents from ann_balance_before),
           j.status
      from jobs.jobs j where j.id = pg_temp.job('c1')$$,
  $$values (null::bigint, null::bigint, null::bigint, 0, true, 'canceled')$$,
  'Given a taken job, when the owner cancels it, then the job has no amount, no shares and no ledger move, and the tech''s balance is the same as before'
);

select results_eq(
  $$values (pg_temp.notes_for('c1', pg_temp.ann())), (pg_temp.notes('c1') - pg_temp.notes_for('c1', pg_temp.ann()))$$,
  $$values (1), (0)$$,
  'Given a taken job, when the owner cancels it, then its tech gets one `job_changed` notification for the job and no other person gets one'
);

select is(
  (select jsonb_agg(o.payload - 'notificationId' || jsonb_build_object('matches', (o.payload ->> 'notificationId')::uuid = n.id))
     from platform.outbox o
     join messaging.notifications n on n.id = (o.payload ->> 'notificationId')::uuid
    where o.name = 'NotificationSaved' and n.job_id = pg_temp.job('c1') and n.category = 'job_changed'),
  jsonb_build_array(jsonb_build_object('userId', pg_temp.ann(), 'jobId', pg_temp.job('c1'),
                                       'category', 'job_changed', 'matches', true)),
  'Given a `job_changed` that should push, when the cancel saves it, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction'
);

select results_eq(
  $$values (pg_temp.notes_for('c4', pg_temp.tia())), (pg_temp.pushes('c4')),
           (pg_temp.notes_for('c5', pg_temp.tia())), (pg_temp.pushes('c5'))$$,
  $$values (1), (0), (1), (1)$$,
  'Given a tech inside quiet hours and a non-urgent job, when the owner cancels it, then the center row is written and no outbox row; for an urgent job, the outbox row is written'
);

select results_eq(
  $$values (pg_temp.answer('c6') ->> 'outcome', (pg_temp.answer('c6') ->> 'tech_notified')::boolean,
            pg_temp.notes('c6'), (pg_temp.row_of('c6')).status)$$,
  $$values ('canceled', false, 0, 'canceled')$$,
  'Given a tech who turned `job_changed` off in that business, when the owner cancels their job, then the cancel succeeds, no notification is written and the answer says the tech was not notified'
);

select results_eq(
  $$values (pg_temp.answer('c7') ->> 'outcome', (pg_temp.answer('c7') ->> 'tech_notified')::boolean,
            pg_temp.notes('c7'))$$,
  $$values ('canceled', false, 0)$$,
  'Given an owner who took the job themselves, when they cancel it, then no notification is written'
);

create temp table c1_again as
  select pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c1', 'Another reason') as answer;
select results_eq(
  $$values ((select answer ->> 'outcome' from c1_again), (select answer -> 'job' ->> 'status' from c1_again),
            (select (answer ->> 'tech_notified')::boolean from c1_again),
            (pg_temp.row_of('c1')).cancel_reason, pg_temp.cancel_events('c1'), pg_temp.notes('c1'))$$,
  $$values ('canceled', 'canceled', false, 'Customer found keys', 1, 1)$$,
  'Given a taken job canceled by the owner, when the same cancel is sent again, then the job comes back unchanged, with no second event and no second notification'
);

select results_eq(
  $$values (pg_temp.answer('c8') ->> 'outcome', pg_temp.answer('c8') -> 'job' ->> 'status',
            (pg_temp.answer('c8') ->> 'tech_notified')::boolean, (pg_temp.row_of('c8')).cancel_reason,
            (pg_temp.row_of('c8')).closed_by,
            (select count(*)::integer from jobs.job_events where job_id = pg_temp.job('c8') and user_id = pg_temp.olive()),
            pg_temp.notes('c8'))$$,
  $$values ('canceled', 'canceled', false, 'Customer left', pg_temp.ann(), 0, 0)$$,
  'Given a taken job closed as customer canceled, when the owner cancels it, then the job comes back unchanged and no notification is written'
);

select results_eq(
  $$values (pg_temp.answer('c9') ->> 'outcome', (pg_temp.row_of('c9')).status, (pg_temp.row_of('c9')).amount_cents,
            (pg_temp.row_of('c9')).tech_share_cents, (pg_temp.row_of('c9')).cancel_reason,
            (select count(*)::integer from ledger.entries where job_id = pg_temp.job('c9')),
            pg_temp.balance(pg_temp.ann()))$$,
  $$values ('illegal', 'done', 20000::bigint, 8000::bigint, null::text, 1, -12000::bigint)$$,
  'Given a done job, when the owner cancels it, then the answer is illegal and the job, its money and the ledger are unchanged'
);

select results_eq(
  $$select n, pg_temp.answer(n) ->> 'outcome', (pg_temp.row_of(n)).status,
           (pg_temp.answer(n) ->> 'tech_notified')::boolean,
           (select count(*)::integer from messaging.notifications
             where job_id = pg_temp.job(n) and category = 'job_changed'),
           pg_temp.offer_answer(n, pg_temp.dan())
      from unnest(array['ca', 'cb']) n order by n$$,
  $$values ('ca', 'canceled', 'canceled', false, 0, null::text),
           ('cb', 'canceled', 'canceled', false, 0, 'canceled')$$,
  'Given a new or offered job, when the owner cancels it, then it is canceled as in B66 and no job_changed notification is written (B219: open offers hear offer_canceled)'
);

select results_eq(
  $$select l.before ->> 'status', l.after ->> 'status', l.after ->> 'cancel_reason'
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.row_id = pg_temp.job('c2')
       and l.after ->> 'status' = 'canceled'$$,
  $$values ('on_the_way', 'canceled', 'changed')$$,
  'Given a taken job cancel, when the audit log is read, then it has the status before and after and the reason as `changed` (ADR 0011)'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('dispatch.cancel_offers(uuid)') is null
       or has_function_privilege(r, to_regprocedure('dispatch.cancel_offers(uuid)'), 'execute')),
  '{}'::text[],
  'Given `dispatch.cancel_offers`, when its grants are checked, then no role can run it'
);

-- Permissions (cc is a taken job nobody may cancel here)

select results_eq(
  $$values (pg_temp.cancel(pg_temp.ann(), pg_temp.key_pro(), 'cc', 'Flat tire') ->> 'error',
            (pg_temp.row_of('cc')).status, pg_temp.notes('cc'))$$,
  $$values ('42501', 'accepted', 0)$$,
  'Given the tech who holds the job, when they cancel it, then it is refused (42501) and the job is unchanged'
);

select results_eq(
  $$values (pg_temp.cancel(pg_temp.cal(), pg_temp.key_pro(), 'cc', 'Cal') ->> 'error',
            (pg_temp.row_of('cc')).status, pg_temp.notes('cc'))$$,
  $$values ('42501', 'accepted', 0)$$,
  'Given someone with `job.cancel` but not `job.view_all`, when they cancel a taken job, then it is refused'
);

select results_eq(
  $$values (pg_temp.cancel(pg_temp.bob(), pg_temp.bob_locks(), 'cc', 'Not mine') ->> 'outcome',
            (pg_temp.row_of('cc')).status, pg_temp.notes('cc'), pg_temp.pushes('cc'))$$,
  $$values ('not_found', 'accepted', 0, 0)$$,
  'Given the owner of business B, when they cancel a taken job of business A, then the answer is not found and A''s job and tech get nothing'
);

select * from finish();
rollback;
