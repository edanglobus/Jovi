-- B297 acceptance: dispatch.send_offers with a tech list sends an open offer again.
-- Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Fixtures, written as the database owner. Olive owns Key Pro; Dani, Mike and Carlos are its
-- techs. Bob owns Bob Locks; Tom is its tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002970a0', '+15550297010', now()),
  ('00000000-0000-0000-0000-0000002970a1', '+15550297011', now()),
  ('00000000-0000-0000-0000-0000002970a2', '+15550297012', now()),
  ('00000000-0000-0000-0000-0000002970a3', '+15550297013', now()),
  ('00000000-0000-0000-0000-0000002970b0', '+15550297020', now()),
  ('00000000-0000-0000-0000-0000002970b1', '+15550297021', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002970a0', '+15550297010', 'Olive'),
  ('00000000-0000-0000-0000-0000002970a1', '+15550297011', 'Dani'),
  ('00000000-0000-0000-0000-0000002970a2', '+15550297012', 'Mike'),
  ('00000000-0000-0000-0000-0000002970a3', '+15550297013', 'Carlos'),
  ('00000000-0000-0000-0000-0000002970b0', '+15550297020', 'Bob'),
  ('00000000-0000-0000-0000-0000002970b1', '+15550297021', 'Tom');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000029700a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000029700b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002970ad', '00000000-0000-0000-0000-00000029700a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002970ae', '00000000-0000-0000-0000-00000029700a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002970bd', '00000000-0000-0000-0000-00000029700b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002970be', '00000000-0000-0000-0000-00000029700b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000029700a'::uuid, '00000000-0000-0000-0000-0000002970ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000029700b', '00000000-0000-0000-0000-0000002970bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000029700a', '00000000-0000-0000-0000-0000002970ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000029700b', '00000000-0000-0000-0000-0000002970be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000029700a', '00000000-0000-0000-0000-0000002970a0', '00000000-0000-0000-0000-0000002970ad', true),
  ('00000000-0000-0000-0000-00000029700a', '00000000-0000-0000-0000-0000002970a1', '00000000-0000-0000-0000-0000002970ae', true),
  ('00000000-0000-0000-0000-00000029700a', '00000000-0000-0000-0000-0000002970a2', '00000000-0000-0000-0000-0000002970ae', true),
  ('00000000-0000-0000-0000-00000029700a', '00000000-0000-0000-0000-0000002970a3', '00000000-0000-0000-0000-0000002970ae', true),
  ('00000000-0000-0000-0000-00000029700b', '00000000-0000-0000-0000-0000002970b0', '00000000-0000-0000-0000-0000002970bd', true),
  ('00000000-0000-0000-0000-00000029700b', '00000000-0000-0000-0000-0000002970b1', '00000000-0000-0000-0000-0000002970be', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000002970e1', '00000000-0000-0000-0000-00000029700a', 'lockout', 'Lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000002970e3', '00000000-0000-0000-0000-00000029700b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000002970f1', '00000000-0000-0000-0000-00000029700a', '+15552970001', 'Carla', '412 7th Ave', 3),
  ('00000000-0000-0000-0000-0000002970f3', '00000000-0000-0000-0000-00000029700b', '+15552970003', null, null, 1);
-- c1..c7 are Key Pro's jobs, one per test; d1 is Bob Locks'.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000002970c' || n)::uuid, '00000000-0000-0000-0000-00000029700a',
         '00000000-0000-0000-0000-0000002970f1', '00000000-0000-0000-0000-0000002970e1',
         '412 7th Ave, Brooklyn, NY 11215', '00000000-0000-0000-0000-0000002970a0'
    from generate_series(1, 7) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000002970d1', '00000000-0000-0000-0000-00000029700b', '00000000-0000-0000-0000-0000002970f3',
   '00000000-0000-0000-0000-0000002970e3', '9 Elm St', '00000000-0000-0000-0000-0000002970b0');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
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
  return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000029700a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000029700b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002970a0'::uuid $$;
create function pg_temp.dani() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002970a1'::uuid $$;
create function pg_temp.mike() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002970a2'::uuid $$;
create function pg_temp.carlos() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002970a3'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002970b0'::uuid $$;
create function pg_temp.tom() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000002970b1'::uuid $$;
create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002970' || n)::uuid
$$;
create function pg_temp.send(business uuid, job uuid, techs uuid[]) returns jsonb language sql as $$
  select pg_temp.try(format('select dispatch.send_offers(%L, %L, %L, null)', business, job, techs))
$$;
create function pg_temp.notify(business uuid, job uuid) returns jsonb language sql as $$
  select pg_temp.try(format('select messaging.notify_offers(%L, %L)', business, job))
$$;
-- Moves every offer (and offer notification) of a job 12 minutes back, as the database owner.
create function pg_temp.age_offers(job uuid) returns void language sql security definer as $$
  update dispatch.job_offers set sent_at = sent_at - interval '12 minutes' where job_id = age_offers.job;
  update messaging.notifications set created_at = created_at - interval '12 minutes'
   where job_id = age_offers.job and category = 'job_offer';
$$;
create function pg_temp.offer(job uuid, tech uuid) returns dispatch.job_offers language sql security definer as $$
  select * from dispatch.job_offers o where o.job_id = offer.job and o.tech_id = offer.tech
$$;
create function pg_temp.offer_rows(job uuid, tech uuid) returns bigint language sql security definer as $$
  select count(*) from messaging.notifications n
   where n.job_id = offer_rows.job and n.user_id = offer_rows.tech and n.category = 'job_offer'
$$;
-- What each offer looked like before the resend.
create temp table before (job uuid, tech uuid, sent_at timestamptz, sent_by uuid, answer text);
create temp table answers (name text primary key, answer jsonb);
grant all on before, answers to public;
create function pg_temp.keep(job uuid) returns void language sql security definer as $$
  insert into before select o.job_id, o.tech_id, o.sent_at, o.sent_by, o.answer
    from dispatch.job_offers o where o.job_id = keep.job
$$;
create function pg_temp.old_sent_at(job uuid, tech uuid) returns timestamptz language sql as $$
  select b.sent_at from before b where b.job = old_sent_at.job and b.tech = old_sent_at.tech
$$;

-- Arrange: first sends, as Olive.
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.send(pg_temp.key_pro(), pg_temp.job('c1'), array[pg_temp.dani()]);
select pg_temp.send(pg_temp.key_pro(), pg_temp.job('c2'), array[pg_temp.dani()]);
select pg_temp.send(pg_temp.key_pro(), pg_temp.job('c3'), array[pg_temp.dani(), pg_temp.mike()]);
select pg_temp.send(pg_temp.key_pro(), pg_temp.job('c4'), array[pg_temp.dani()]);
select pg_temp.send(pg_temp.key_pro(), pg_temp.job('c5'), array[pg_temp.dani()]);
select pg_temp.send(pg_temp.key_pro(), pg_temp.job('c6'), array[pg_temp.dani()]);
select pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c6'));
select pg_temp.as_caller(pg_temp.bob());
select pg_temp.send(pg_temp.bob_locks(), pg_temp.job('d1'), array[pg_temp.tom()]);

-- Offers sent 12 minutes ago. c1's offer reads as sent by Mike, so a new sent_by shows.
select pg_temp.as_owner();
select pg_temp.age_offers(pg_temp.job(j)) from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'd1']) j;
update dispatch.job_offers set sent_by = pg_temp.mike() where job_id = pg_temp.job('c1');
update dispatch.job_offers set answer = 'declined', answered_at = now() - interval '5 minutes'
 where job_id = pg_temp.job('c4') and tech_id = pg_temp.dani();
select pg_temp.keep(pg_temp.job(j)) from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'd1']) j;
insert into answers values ('rows_before', to_jsonb(pg_temp.offer_rows(pg_temp.job('c6'), pg_temp.dani())));

-- Act: resends, as Olive.
select pg_temp.as_caller(pg_temp.olive());
insert into answers values ('c1', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c1'), array[pg_temp.dani()]));
insert into answers values ('c2', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c2'), array[pg_temp.dani(), pg_temp.carlos()]));
insert into answers values ('c3', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c3'), array[pg_temp.dani()]));
insert into answers values ('c4', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c4'), array[pg_temp.dani()]));
insert into answers values ('c5', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c5'), null));
insert into answers values ('c6', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c6'), array[pg_temp.dani()]));
insert into answers values ('c6_notify', pg_temp.notify(pg_temp.key_pro(), pg_temp.job('c6')));
insert into answers values ('c7', pg_temp.send(pg_temp.key_pro(), pg_temp.job('c7'), array[pg_temp.tom()]));
select pg_temp.as_owner();

-- Database dispatch.send_offers with a tech list

select is(
  array[(select answer ->> 'outcome' from answers where name = 'c1'),
        coalesce((pg_temp.offer(pg_temp.job('c1'), pg_temp.dani())).answer, 'open'),
        ((pg_temp.offer(pg_temp.job('c1'), pg_temp.dani())).sent_at
           > pg_temp.old_sent_at(pg_temp.job('c1'), pg_temp.dani()))::text,
        ((pg_temp.offer(pg_temp.job('c1'), pg_temp.dani())).sent_by = pg_temp.olive())::text],
  array['sent', 'open', 'true', 'true'],
  'Given Dani holds an open offer sent 12 minutes ago, when the owner sends with `techs` [Dani], then the outcome is `sent` and Dani''s offer is still open with a new `sent_at` and `sent_by` the owner'
);

select is(
  array[((pg_temp.offer(pg_temp.job('c2'), pg_temp.dani())).sent_at
           > pg_temp.old_sent_at(pg_temp.job('c2'), pg_temp.dani()))::text,
        coalesce((pg_temp.offer(pg_temp.job('c2'), pg_temp.carlos())).answer,
                 case when (pg_temp.offer(pg_temp.job('c2'), pg_temp.carlos())).id is null then 'none' else 'open' end),
        (pg_temp.old_sent_at(pg_temp.job('c2'), pg_temp.carlos()) is null)::text],
  array['true', 'open', 'true'],
  'Given Dani holds an open offer and Carlos has none, when the owner sends with [Dani, Carlos], then Dani''s `sent_at` is new and Carlos gets a new open offer'
);

select is(
  array[((pg_temp.offer(pg_temp.job('c3'), pg_temp.mike())).sent_at
           = pg_temp.old_sent_at(pg_temp.job('c3'), pg_temp.mike()))::text,
        ((pg_temp.offer(pg_temp.job('c3'), pg_temp.dani())).sent_at
           > pg_temp.old_sent_at(pg_temp.job('c3'), pg_temp.dani()))::text],
  array['true', 'true'],
  'Given Dani and Mike hold open offers, when the owner sends with [Dani], then Mike''s offer keeps its old `sent_at`'
);

select is(
  array[(pg_temp.offer(pg_temp.job('c4'), pg_temp.dani())).answer,
        ((pg_temp.offer(pg_temp.job('c4'), pg_temp.dani())).sent_at
           = pg_temp.old_sent_at(pg_temp.job('c4'), pg_temp.dani()))::text],
  array['declined', 'true'],
  'Given Dani declined, when the owner sends with [Dani], then Dani''s offer stays declined with its old `sent_at`'
);

select is(
  array[(select answer ->> 'outcome' from answers where name = 'c5'),
        ((pg_temp.offer(pg_temp.job('c5'), pg_temp.dani())).sent_at
           = pg_temp.old_sent_at(pg_temp.job('c5'), pg_temp.dani()))::text],
  array['sent', 'true'],
  'Given Dani holds an open offer, when the owner sends with no list (`techs` null), then Dani''s `sent_at` does not change (today''s rule)'
);

select is(
  array[(select n ->> 'push' from answers, jsonb_array_elements(answer -> 'notifications') n
          where name = 'c6_notify' and (n ->> 'user_id')::uuid = pg_temp.dani()),
        (pg_temp.offer_rows(pg_temp.job('c6'), pg_temp.dani())
           - (select (answer #>> '{}')::int from answers where name = 'rows_before'))::text],
  array['true', '1'],
  'Given Dani''s offer `sent_at` is new after a resend, when `messaging.notify_offers` runs, then Dani gets a second `job_offer` row marked push'
);

select is(
  array[(select answer ->> 'outcome' from answers where name = 'c7'),
        ((pg_temp.offer(pg_temp.job('d1'), pg_temp.tom())).sent_at
           = pg_temp.old_sent_at(pg_temp.job('d1'), pg_temp.tom()))::text,
        coalesce((pg_temp.offer(pg_temp.job('d1'), pg_temp.tom())).answer, 'open'),
        ((pg_temp.offer(pg_temp.job('c7'), pg_temp.tom())).id is null)::text],
  array['bad_techs', 'true', 'open', 'true'],
  'Given a tech of business B, when an owner of A sends A''s job with that tech listed, then the outcome is `bad_techs` and no offer of B changes'
);

select * from finish();
rollback;
