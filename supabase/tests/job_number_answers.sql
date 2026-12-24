-- B185 acceptance: job number on every job answer.
-- Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere
-- Every SQL function that answers a job builds it through jobs.job_answer, which carries `number`
-- (20261215062200). This file calls each one as its real caller and checks the answer's job has the
-- saved number, so a later replace cannot drop it. Callers of another business get no number.
begin;
set local check_function_bodies = off;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-000' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- Lou (1) owns A (business 1); Mike (10) and Sam (11) are techs in A. Bea (2) owns B (business 2).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555100' || lpad(n, 4, '0'), now() from unnest(array['1','2','10','11']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555100' || lpad(n, 4, '0'), nm
    from unnest(array['1','2','10','11'], array['Lou','Bea','Mike','Sam']) as t(n, nm);
create function pg_temp.biz(n text) returns void language plpgsql as $$
begin
  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (pg_temp.u('b', n), 'Biz ' || n, 'America/Chicago', 40);
  insert into identity.roles (id, business_id, key, name) values
    (pg_temp.u('f', n || '1'), pg_temp.u('b', n), 'owner', 'Owner'),
    (pg_temp.u('f', n || '2'), pg_temp.u('b', n), 'technician', 'Technician');
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select pg_temp.u('b', n), pg_temp.u('f', n || '1'), key from identity.permissions
    union all
    select pg_temp.u('b', n), pg_temp.u('f', n || '2'), k
      from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
  insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
    (pg_temp.u('d', n), pg_temp.u('b', n), 'car_lockout', 'Car lockout', 'car', 30);
end $$;
select pg_temp.biz('1'), pg_temp.biz('2');
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.u('b', '1'), pg_temp.u('a', '1'), pg_temp.u('f', '11'), null),
  (pg_temp.u('b', '2'), pg_temp.u('a', '2'), pg_temp.u('f', '21'), null),
  (pg_temp.u('b', '1'), pg_temp.u('a', '10'), pg_temp.u('f', '12'), 30),
  (pg_temp.u('b', '1'), pg_temp.u('a', '11'), pg_temp.u('f', '12'), 30);

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u('a', person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Each function's answer, kept by name. Filled as the real caller, read back as the superuser.
create temp table answers (fn text primary key, job uuid not null, answer jsonb);
grant insert, select on answers to jovi_api;
create function pg_temp.keep(fn text, job text, answer jsonb) returns void language sql as $$
  insert into answers values (fn, pg_temp.u('e', job), answer)
$$;
-- The answer's job number against the saved one: 'same' when they match.
create function pg_temp.number_of(name text) returns text language sql as $$
  select case
           when a.answer #> '{job}' is null then 'no job: ' || coalesce(a.answer ->> 'outcome', 'null')
           when not (a.answer -> 'job') ? 'number' then 'no number key'
           when (a.answer #>> '{job,number}')::integer = j.number then 'same'
           else 'other number: ' || (a.answer #>> '{job,number}')
         end
    from answers a join jobs.jobs j on j.id = a.job
   where a.fn = name
$$;
create function pg_temp.money(amount bigint) returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', amount, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
    'tech_percent', 30, 'tech_share_cents', amount * 30 / 100,
    'business_share_cents', amount - amount * 30 / 100,
    'balance_change_cents', 0 - (amount - amount * 30 / 100))
$$;
create function pg_temp.create(job text) returns jsonb language sql as $$
  select jobs.create_job(pg_temp.u('e', job), pg_temp.u('b', '1'), '+1555700' || lpad(job, 4, '0'),
    'Carla', '1 Main St', pg_temp.u('d', '1'), null, false, null, null, null, '{}', true)
$$;

-- Lou: e1 goes by offer to Mike, e2 is assigned to Sam, e3 stays new and is canceled.
select pg_temp.as_caller('1');
select pg_temp.keep('jobs.create_job', '1', pg_temp.create('1'));
select pg_temp.create('2'), pg_temp.create('3');
select pg_temp.keep('jobs.edit_job', '1',
  jobs.edit_job(pg_temp.u('b', '1'), pg_temp.u('e', '1'), '{"address": "2 Oak St"}'));
select pg_temp.keep('dispatch.send_offers', '1',
  dispatch.send_offers(pg_temp.u('b', '1'), pg_temp.u('e', '1'), array[pg_temp.u('a', '10')], null));
select pg_temp.keep('dispatch.assign_job', '2',
  dispatch.assign_job(pg_temp.u('b', '1'), pg_temp.u('e', '2'), pg_temp.u('a', '11'), true));
select pg_temp.keep('jobs.cancel_job', '3',
  jobs.cancel_job(pg_temp.u('b', '1'), pg_temp.u('e', '3'), 'Customer found keys'));

-- Mike takes e1, opens the work view, goes there and closes it done.
select pg_temp.as_caller('10');
select pg_temp.keep('dispatch.accept_offer', '1',
  dispatch.accept_offer(pg_temp.u('b', '1'), pg_temp.u('e', '1')));
select pg_temp.keep('jobs.work_view', '1', jobs.work_view(pg_temp.u('b', '1'), pg_temp.u('e', '1')));
select pg_temp.keep('jobs.move_status', '1',
  jobs.move_status(pg_temp.u('b', '1'), pg_temp.u('e', '1'), 'on_the_way', null, null, null));
select jobs.move_status(pg_temp.u('b', '1'), pg_temp.u('e', '1'), 'arrived', null, null, null);
select pg_temp.keep('jobs.close_job', '1',
  jobs.close_job(pg_temp.u('b', '1'), pg_temp.u('e', '1'), 'done', pg_temp.money(20000), null));

-- Lou corrects the amount.
select pg_temp.as_caller('1');
select pg_temp.keep('jobs.correct_amount', '1',
  jobs.correct_amount(pg_temp.u('b', '1'), pg_temp.u('e', '1'), jsonb_build_object(
    'amount_cents', 25000, 'tech_share_cents', 7500, 'business_share_cents', 17500,
    'balance_change_cents', -17500, 'reason', 'Price fixed')));

-- Bea (business B) tries A's job e2 with her own business id.
select pg_temp.as_caller('2');
create temp table outsider as select array[
  jobs.move_status(pg_temp.u('b', '2'), pg_temp.u('e', '2'), 'on_the_way', null, null, null),
  jobs.cancel_job(pg_temp.u('b', '2'), pg_temp.u('e', '2'), 'Not mine'),
  jobs.close_job(pg_temp.u('b', '2'), pg_temp.u('e', '2'), 'done', pg_temp.money(20000), null),
  jobs.correct_amount(pg_temp.u('b', '2'), pg_temp.u('e', '1'), jsonb_build_object(
    'amount_cents', 1000, 'tech_share_cents', 300, 'business_share_cents', 700,
    'balance_change_cents', -700, 'reason', 'Price fixed'))
] as tries;
reset role;

select is(pg_temp.number_of(fn), 'same',
  'Given each SQL function that answers a job (move status, cancel, close, correct, work view, send offers, assign, accept, create, edit), when it answers, then its job has the `number` key with the saved number: ' || fn)
  from unnest(array['jobs.move_status', 'jobs.cancel_job', 'jobs.close_job', 'jobs.correct_amount',
                    'jobs.work_view', 'dispatch.send_offers', 'dispatch.assign_job',
                    'dispatch.accept_offer', 'jobs.create_job', 'jobs.edit_job']) fn;

select is(
  (select array_agg(t ->> 'outcome') from outsider, unnest(tries) t),
  array['not_found', 'not_found', 'not_found', 'not_found'],
  'Given business A''s job and a user of business B, when B moves, cancels, closes or corrects it, then they get 404 and no number'
);
select ok(
  (select bool_and(t::text not like '%number%') from outsider, unnest(tries) t),
  'Given business A''s job and a user of business B, when B moves, cancels, closes or corrects it, then no answer has a number'
);

select * from finish();
rollback;
