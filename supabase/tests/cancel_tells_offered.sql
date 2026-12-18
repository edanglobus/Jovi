-- B219 acceptance: owner cancel tells techs with an open offer. Spec: agent-os/specs/2026-12-18-1900-cancel-tells-offered
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Ids: Key Pro people and jobs end in 0002190000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000219' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.dan() returns uuid language sql immutable as $$ select pg_temp.id('0000a3') $$;
create function pg_temp.tia() returns uuid language sql immutable as $$ select pg_temp.id('0000a6') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0000a7') $$;
create function pg_temp.quinn() returns uuid language sql immutable as $$ select pg_temp.id('0000a8') $$;
create function pg_temp.rex() returns uuid language sql immutable as $$ select pg_temp.id('0000a9') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.bea() returns uuid language sql immutable as $$ select pg_temp.id('0000b1') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive owns Key Pro (and may take jobs); Ann, Dan and
-- Tia are its techs, Sam turned job_changed off (B257: offer_canceled follows it), Quinn is in quiet hours now, Rex left the
-- team. Bob owns Bob Locks, Bea is his tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15552192010', now()),
  (pg_temp.ann(), '+15552192011', now()),
  (pg_temp.dan(), '+15552192013', now()),
  (pg_temp.tia(), '+15552192016', now()),
  (pg_temp.sam(), '+15552192017', now()),
  (pg_temp.quinn(), '+15552192018', now()),
  (pg_temp.rex(), '+15552192019', now()),
  (pg_temp.bob(), '+15552192020', now()),
  (pg_temp.bea(), '+15552192021', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15552192010', 'Olive'),
  (pg_temp.ann(), '+15552192011', 'Ann'),
  (pg_temp.dan(), '+15552192013', 'Dan'),
  (pg_temp.tia(), '+15552192016', 'Tia'),
  (pg_temp.sam(), '+15552192017', 'Sam'),
  (pg_temp.quinn(), '+15552192018', 'Quinn'),
  (pg_temp.rex(), '+15552192019', 'Rex'),
  (pg_temp.bob(), '+15552192020', 'Bob'),
  (pg_temp.bea(), '+15552192021', 'Bea');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000bd'), pg_temp.bob_locks(), 'owner', 'Owner'),
  (pg_temp.id('0000be'), pg_temp.bob_locks(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('0000ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000be'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.dan(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.tia(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.quinn(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.rex(), pg_temp.id('0000ae'), false),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true),
  (pg_temp.bob_locks(), pg_temp.bea(), pg_temp.id('0000be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15551112222', 'Carla', '1 Main St', 12);

-- Key Pro jobs: c1 offered (Ann, Dan open; Tia declined) | c2 offered (Quinn open) | c3 urgent,
-- offered (Quinn open) | c4 offered (Sam open) | c5 accepted by Ann (Dan's offer taken) |
-- c6 offered (Olive and Ann open) | c7 offered (Rex open, left the team) | c8 offered (Dan open,
-- Bob tries it)
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       created_by)
  select pg_temp.job(j.n), pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'),
         j.status, j.tech, '1 Main St, Austin', j.urgent, pg_temp.olive()
    from (values
      ('c1', 'offered', null::uuid, false),
      ('c2', 'offered', null, false),
      ('c3', 'offered', null, true),
      ('c4', 'offered', null, false),
      ('c5', 'accepted', pg_temp.ann(), false),
      ('c6', 'offered', null, false),
      ('c7', 'offered', null, false),
      ('c8', 'offered', null, false)
    ) as j (n, status, tech, urgent);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at)
  select pg_temp.key_pro(), pg_temp.job(o.n), o.tech, pg_temp.olive(), o.answer,
         case when o.answer is not null then now() end
    from (values
      ('c1', pg_temp.ann(), null::text),
      ('c1', pg_temp.dan(), null),
      ('c1', pg_temp.tia(), 'declined'),
      ('c2', pg_temp.quinn(), null),
      ('c3', pg_temp.quinn(), null),
      ('c4', pg_temp.sam(), null),
      ('c5', pg_temp.ann(), 'accepted'),
      ('c5', pg_temp.dan(), 'taken'),
      ('c6', pg_temp.olive(), null),
      ('c6', pg_temp.ann(), null),
      ('c7', pg_temp.rex(), null),
      ('c8', pg_temp.dan(), null)
    ) as o (n, tech, answer);
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.key_pro(), pg_temp.sam(), 'job_changed', false);
insert into messaging.quiet_hours (business_id, user_id, starts, ends) values
  (pg_temp.key_pro(), pg_temp.quinn(),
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
create function pg_temp.cancel(person uuid, business uuid, n text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    answer := jobs.cancel_job(business, pg_temp.job(n), 'Customer found keys');
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- The person's center row for the job, read as them through the API.
create function pg_temp.center_row(person uuid, n text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    answer := messaging.notifications_page(null, null, null, 100);
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return (select r from jsonb_array_elements(answer -> 'notifications') r
           where r ->> 'job_id' = pg_temp.job(n)::text and r ->> 'category' = 'offer_canceled');
end
$$;

-- Reads as the database owner.
create function pg_temp.told(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and user_id = person and category = 'offer_canceled'
$$;
create function pg_temp.told_all(n text) returns integer language sql as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and category = 'offer_canceled'
$$;
create function pg_temp.pushes(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(n)::text
     and payload ->> 'userId' = person::text and payload ->> 'category' = 'offer_canceled'
$$;

-- Olive cancels the jobs (c1 twice, the second a repeat). Bob tries Key Pro's c8.
create temp table answers (name text primary key, answer jsonb);
insert into answers values ('c1', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c1'));
insert into answers values ('c1_again', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c1'));
insert into answers values
  ('c2', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c2')),
  ('c3', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c3')),
  ('c4', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c4')),
  ('c5', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c5')),
  ('c6', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c6')),
  ('c7', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c7')),
  ('c8_bob', pg_temp.cancel(pg_temp.bob(), pg_temp.bob_locks(), 'c8'));
create function pg_temp.answer(n text) returns jsonb language sql as $$
  select answer from answers where name = n
$$;

-- Database

select results_eq(
  $$values (pg_temp.answer('c1') ->> 'outcome', (pg_temp.answer('c1') ->> 'offers_notified')::integer,
            pg_temp.told('c1', pg_temp.ann()), pg_temp.told('c1', pg_temp.dan()),
            pg_temp.told('c1', pg_temp.tia()))$$,
  $$values ('canceled', 2, 1, 1, 0)$$,
  'Given an offered job with open offers to Ann and Dan and a declined offer from Tia, when the owner cancels it, then Ann and Dan each get one `offer_canceled` for the job, Tia gets none, and the answer says 2 were notified'
);

select results_eq(
  $$select o.payload ->> 'userId', o.payload ->> 'jobId', o.payload ->> 'category',
           o.payload ->> 'notificationId' = n.id::text, o.business_id
      from platform.outbox o
      join messaging.notifications n on n.id::text = o.payload ->> 'notificationId'
     where o.name = 'NotificationSaved' and o.payload ->> 'jobId' = pg_temp.job('c1')::text
     order by o.payload ->> 'userId'$$,
  $$values (pg_temp.ann()::text, pg_temp.job('c1')::text, 'offer_canceled', true, pg_temp.key_pro()),
           (pg_temp.dan()::text, pg_temp.job('c1')::text, 'offer_canceled', true, pg_temp.key_pro())$$,
  'Given an `offer_canceled` that should push, when the cancel saves it, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction'
);

select results_eq(
  $$values (pg_temp.told('c2', pg_temp.quinn()), pg_temp.pushes('c2', pg_temp.quinn()),
            pg_temp.told('c3', pg_temp.quinn()), pg_temp.pushes('c3', pg_temp.quinn()))$$,
  $$values (1, 0, 1, 1)$$,
  'Given a tech inside quiet hours and a non-urgent job, when the owner cancels it, then the center row is written and no outbox row; for an urgent job, the outbox row is written'
);

select results_eq(
  $$values (pg_temp.answer('c4') ->> 'outcome', pg_temp.told('c4', pg_temp.sam()),
            pg_temp.pushes('c4', pg_temp.sam()))$$,
  $$values ('canceled', 0, 0)$$,
  'Given a tech who turned `job_changed` off in that business (B257: `offer_canceled` follows it), when the owner cancels the job, then the cancel succeeds and that tech gets no notification'
);

select results_eq(
  $$values (pg_temp.answer('c5') ->> 'outcome', (pg_temp.answer('c5') ->> 'offers_notified')::integer,
            pg_temp.told_all('c5'))$$,
  $$values ('canceled', 0, 0)$$,
  'Given a taken job with another tech''s offer answered taken, when the owner cancels it, then no `offer_canceled` is written and the answer says 0 were notified'
);

select results_eq(
  $$values (pg_temp.told('c6', pg_temp.olive()), pg_temp.told('c6', pg_temp.ann()))$$,
  $$values (0, 1)$$,
  'Given an owner who sent the offer to themselves, when they cancel the job, then they get no `offer_canceled`'
);

select results_eq(
  $$values (pg_temp.answer('c7') ->> 'outcome', pg_temp.told('c7', pg_temp.rex()))$$,
  $$values ('canceled', 0)$$,
  'Given a tech whose open offer outlived their membership, when the owner cancels the job, then they get no `offer_canceled`'
);

select results_eq(
  $$values (pg_temp.answer('c1_again') ->> 'outcome', pg_temp.told_all('c1'),
            (select count(*)::integer from platform.outbox
              where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job('c1')::text))$$,
  $$values ('canceled', 2, 2)$$,
  'Given an offered job canceled by the owner, when the same cancel is sent again, then no second `offer_canceled` is written'
);

select ok(
  messaging.is_category('offer_canceled'),
  'Given `messaging.is_category`, when it reads `offer_canceled`, then it is a category'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('messaging.notify_offer_canceled(uuid, uuid, uuid[])') is null
       or has_function_privilege(r, to_regprocedure('messaging.notify_offer_canceled(uuid, uuid, uuid[])'), 'execute')),
  '{}'::text[],
  'Given `messaging.notify_offer_canceled`, when its grants are checked, then no role can run it'
);

-- Permissions

select results_eq(
  $$values (pg_temp.answer('c8_bob') ->> 'outcome', pg_temp.told_all('c8'),
            (select count(*)::integer from messaging.notifications
              where user_id in (pg_temp.bob(), pg_temp.bea())))$$,
  $$values ('not_found', 0, 0)$$,
  'Given owners of business A and B, when A''s owner cancels an offered job, then only A''s offered techs get `offer_canceled` and B''s people get none'
);

select results_eq(
  $$values (pg_temp.center_row(pg_temp.ann(), 'c1') is not null,
            pg_temp.center_row(pg_temp.ann(), 'c1') -> 'job_title')$$,
  $$values (true, 'null'::jsonb)$$,
  'Given a tech with an open offer, when they read their center after the cancel, then the row has no job title'
);

select * from finish();
rollback;
