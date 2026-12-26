-- B662 acceptance: accept, status, hand back, close and who sees the customer are a core (takes
-- the person, granted to no one) and the app's door (checks who asks), with no change in the app.
-- Spec: agent-os/specs/2026-12-25-2200-job-by-link, ADR 0024
-- A core is called here by the database owner with no token claims, as a page function will.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Fixtures. Olive owns Key Pro; Ann and Dan are its techs. Pat has no membership (stands in for
-- an outside tech). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at)
  select ('00000000-0000-0000-0000-0000000662' || n)::uuid, '+1555066' || translate(n, 'abcde', '12345') || '00', now()
    from unnest(array['a0', 'a1', 'a3', 'a9', 'b0']) n;
insert into identity.users (id, phone, name)
  select ('00000000-0000-0000-0000-0000000662' || n)::uuid, '+1555066' || translate(n, 'abcde', '12345') || '00', name
    from (values ('a0', 'Olive'), ('a1', 'Ann'), ('a3', 'Dan'), ('a9', 'Pat'), ('b0', 'Bob')) p(n, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000066200a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000066200b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000662ad', '00000000-0000-0000-0000-00000066200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000662ae', '00000000-0000-0000-0000-00000066200a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000662bd', '00000000-0000-0000-0000-00000066200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000066200a'::uuid, '00000000-0000-0000-0000-0000000662ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000066200b', '00000000-0000-0000-0000-0000000662bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000066200a', '00000000-0000-0000-0000-0000000662ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000066200a', '00000000-0000-0000-0000-0000000662a0', '00000000-0000-0000-0000-0000000662ad'),
  ('00000000-0000-0000-0000-00000066200a', '00000000-0000-0000-0000-0000000662a1', '00000000-0000-0000-0000-0000000662ae'),
  ('00000000-0000-0000-0000-00000066200a', '00000000-0000-0000-0000-0000000662a3', '00000000-0000-0000-0000-0000000662ae'),
  ('00000000-0000-0000-0000-00000066200b', '00000000-0000-0000-0000-0000000662b0', '00000000-0000-0000-0000-0000000662bd');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000662e1', '00000000-0000-0000-0000-00000066200a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000662f1', '00000000-0000-0000-0000-00000066200a', '+15551112222', 'Carla', '1 Main St', 9);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, created_by)
  select ('00000000-0000-0000-0000-0000000662' || n)::uuid, '00000000-0000-0000-0000-00000066200a',
         '00000000-0000-0000-0000-0000000662f1', '00000000-0000-0000-0000-0000000662e1',
         '1 Main St, Austin', 'Gate 42', '00000000-0000-0000-0000-0000000662a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9',
                      'd1', 'd2', 'd3', 'd4', 'd5', 'd6']) n;

grant usage on schema extensions to jovi_api;

create function pg_temp.biz() returns uuid language sql as $$
  select '00000000-0000-0000-0000-00000066200a'::uuid
$$;
create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000662' || n)::uuid
$$;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- The database owner with no caller, as inside a page function.
create function pg_temp.no_caller() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

create function pg_temp.walk(n text, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.id(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.id(n);
  end loop;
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
create function pg_temp.word(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'outcome', 'error ' || (answer ->> 'error'))
$$;

create temp table fixtures (id uuid);

-- Everything a call may change, without the random ids.
create function pg_temp.state() returns jsonb language sql security definer as $$
  select jsonb_build_object(
    'jobs', (select jsonb_agg(to_jsonb(j) - 'updated_at' order by j.id) from jobs.jobs j
              where j.business_id = pg_temp.biz()),
    'parts', (select jsonb_agg(jsonb_build_array(job_id, line, name, quantity, cost_cents, paid_by)
                               order by job_id, line) from jobs.job_parts where business_id = pg_temp.biz()),
    'offers', (select jsonb_agg(jsonb_build_array(job_id, tech_id, answer) order by job_id, tech_id)
                 from dispatch.job_offers where business_id = pg_temp.biz()),
    'hand_backs', (select jsonb_agg(jsonb_build_array(job_id, tech_id, reason, from_status) order by job_id)
                     from dispatch.hand_backs where business_id = pg_temp.biz()),
    'events', (select jsonb_agg(e order by e::text) from (
                 select jsonb_build_array(job_id, from_status, to_status, user_id, lat, lng, accuracy_m) e
                   from jobs.job_events where business_id = pg_temp.biz()) x),
    'ledger', (select jsonb_agg(jsonb_build_array(job_id, tech_id, kind, cents, created_by) order by job_id)
                 from ledger.entries where business_id = pg_temp.biz()),
    'notices', (select jsonb_agg(jsonb_build_array(job_id, user_id, category)
                                 order by job_id, user_id, category)
                  from messaging.notifications where business_id = pg_temp.biz()),
    'outbox', (select jsonb_object_agg(name, n) from (
                 select name, count(*) n from platform.outbox where business_id = pg_temp.biz()
                  group by name) x),
    'audit', (select jsonb_agg(a order by a::text) from (
                select jsonb_build_array(action, actor_user_id, changed_columns) a
                  from audit.log where business_id = pg_temp.biz()
                 and id not in (select id from fixtures)) x))
$$;

-- Makes a call, keeps its answer and what it changed, then undoes it. A caller runs the door as
-- the API; no caller runs a core.
create function pg_temp.dry(caller uuid, statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
  seen jsonb;
begin
  begin
    if caller is null then
      perform pg_temp.no_caller();
    else
      perform pg_temp.as_caller(caller);
    end if;
    execute statement into answer;
    reset role;
    seen := jsonb_build_object('answer', answer, 'state', pg_temp.state());
    raise exception 'undo' using errcode = 'P9999';
  exception
    when sqlstate 'P9999' then null;
    when others then seen := jsonb_build_object('error', sqlstate, 'message', sqlerrm);
  end;
  reset role;
  return seen;
end
$$;

-- Audit rows written after the last mark, and who they name.
create temp table marked (id uuid);
create function pg_temp.mark() returns void language sql security definer as $$
  delete from marked;
  insert into marked select id from audit.log;
$$;
create function pg_temp.actors() returns text[] language sql security definer as $$
  select array_agg(distinct coalesce(right(actor_user_id::text, 2), 'nobody'))
    from audit.log where id not in (select id from marked)
$$;
create function pg_temp.last_by(n text) returns text language sql as $$
  select right(user_id::text, 2) from jobs.job_events where job_id = pg_temp.id(n)
   order by occurred_at desc limit 1
$$;

-- $200, $30 parts of the tech and $10 of the business, 30%, cash with the tech.
create function pg_temp.money() returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', 20000,
    'parts', jsonb_build_array(
      jsonb_build_object('name', 'Cylinder', 'quantity', 1, 'cost_cents', 3000, 'paid_by', 'tech'),
      jsonb_build_object('name', 'Screws', 'quantity', 2, 'cost_cents', 1000, 'paid_by', 'business')),
    'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 30,
    'tech_share_cents', 7800, 'business_share_cents', 12200, 'balance_change_cents', -12200)
$$;

-- SQL text of each door and its core.
create function pg_temp.accept_door(n text) returns text language sql as $$
  select format('select dispatch.accept_offer(%L, %L)', pg_temp.biz(), pg_temp.id(n))
$$;
create function pg_temp.accept_core(n text, who text) returns text language sql as $$
  select format('select dispatch.accept_offer_as(%L, %L, %L)', pg_temp.biz(), pg_temp.id(n), pg_temp.id(who))
$$;
create function pg_temp.move_door(n text, to_status text) returns text language sql as $$
  select format('select jobs.move_status(%L, %L, %L, 30.5, -97.5, 10)', pg_temp.biz(), pg_temp.id(n), to_status)
$$;
create function pg_temp.move_core(n text, who text, to_status text) returns text language sql as $$
  select format('select jobs.move_status_as(%L, %L, %L, %L, 30.5, -97.5, 10)',
                pg_temp.biz(), pg_temp.id(n), pg_temp.id(who), to_status)
$$;
create function pg_temp.back_door(n text, reason text) returns text language sql as $$
  select format('select dispatch.hand_back(%L, %L, %L)', pg_temp.biz(), pg_temp.id(n), reason)
$$;
create function pg_temp.back_core(n text, who text, reason text) returns text language sql as $$
  select format('select dispatch.hand_back_as(%L, %L, %L, %L)', pg_temp.biz(), pg_temp.id(n), pg_temp.id(who), reason)
$$;
create function pg_temp.close_door(n text, result text, money jsonb, why text) returns text language sql as $$
  select format('select jobs.close_job(%L, %L, %L, %L, %L)', pg_temp.biz(), pg_temp.id(n), result, money, why)
$$;
create function pg_temp.close_core(n text, who text, result text, money jsonb, why text) returns text
language sql as $$
  select format('select jobs.close_job_as(%L, %L, %L, %L, %L, %L)',
                pg_temp.biz(), pg_temp.id(n), pg_temp.id(who), result, money, why)
$$;
create function pg_temp.view_door(n text, result text) returns text language sql as $$
  select format('select jobs.close_view(%L, %L, %L)', pg_temp.biz(), pg_temp.id(n), result)
$$;
create function pg_temp.view_core(n text, who text, result text) returns text language sql as $$
  select format('select jobs.close_view_as(%L, %L, %L, %L)', pg_temp.biz(), pg_temp.id(n), pg_temp.id(who), result)
$$;

-- c1 is offered to Ann and Dan through the door; c2 to Pat by hand (send_offers takes members).
select pg_temp.as_caller(pg_temp.id('a0'));
select dispatch.send_offers(pg_temp.biz(), pg_temp.id('c1'), array[pg_temp.id('a1'), pg_temp.id('a3')], null);
select pg_temp.no_caller();
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
  values (pg_temp.biz(), pg_temp.id('c2'), pg_temp.id('a9'), pg_temp.id('a0'));
update jobs.jobs set status = 'offered' where id = pg_temp.id('c2');
select pg_temp.walk('c3', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('c4', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('c5', pg_temp.id('a1'), array['accepted', 'on_the_way']);
select pg_temp.walk('c6', pg_temp.id('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c7', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('c8', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('c9', pg_temp.id('a9'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d1', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('d2', pg_temp.id('a3'), array['accepted', 'on_the_way', 'arrived', 'done']);
select pg_temp.walk('d3', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('d4', pg_temp.id('a1'), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d5', pg_temp.id('a1'), array['accepted']);
select pg_temp.walk('d6', pg_temp.id('a1'), array['accepted']);
update jobs.jobs set deleted_at = now() where id = pg_temp.id('d3');

-- The audit rows of the fixtures, left out of state().
insert into fixtures select id from audit.log;

-- The core (red) -------------------------------------------------------------------------------

create function pg_temp.cores() returns table (f text) language sql as $$
  values ('dispatch.accept_offer_as(uuid,uuid,uuid)'),
         ('jobs.move_status_as(uuid,uuid,uuid,text,double precision,double precision,double precision)'),
         ('dispatch.hand_back_as(uuid,uuid,uuid,text)'),
         ('jobs.close_view_as(uuid,uuid,uuid,text)'),
         ('jobs.close_job_as(uuid,uuid,uuid,text,jsonb,text)'),
         ('jobs.sees_customer_as(jobs.jobs,uuid,uuid[])')
$$;

select is(
  (select array_agg(f order by f) from pg_temp.cores() where to_regprocedure(f) is null),
  null,
  'Given the app''s accept, status, hand back, close and who sees the customer, when their core is split out, then each core exists and takes the person''s id'
);

select is(
  (select array_agg(format('%s %s', c.f, r) order by 1)
     from pg_temp.cores() c
    cross join unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure(c.f) is null
       or has_function_privilege(r, to_regprocedure(c.f), 'EXECUTE')),
  null,
  'Given a core, when its grants are checked, then neither the API role, public nor any other role can run it'
);

select is(
  pg_temp.dry(null, pg_temp.accept_core('c1', 'a1')),
  pg_temp.dry(pg_temp.id('a1'), pg_temp.accept_door('c1')),
  'Given an open offer, when accept runs as its core with no caller, then the answer, job, offers, events, notices and audit are the same as through the door'
);
select is(
  pg_temp.dry(null, pg_temp.move_core('c3', 'a1', 'on_the_way')),
  pg_temp.dry(pg_temp.id('a1'), pg_temp.move_door('c3', 'on_the_way')),
  'Given the tech''s accepted job, when status runs as its core, then the answer and every write are the same as through the door'
);
select is(
  pg_temp.dry(null, pg_temp.move_core('c4', 'a0', 'on_the_way')),
  pg_temp.dry(pg_temp.id('a0'), pg_temp.move_door('c4', 'on_the_way')),
  'Given the owner and a tech''s job, when status runs as its core with the owner''s id, then it is the same as through the door'
);
select is(
  pg_temp.dry(null, pg_temp.back_core('c5', 'a1', '  Flat tire ')),
  pg_temp.dry(pg_temp.id('a1'), pg_temp.back_door('c5', '  Flat tire ')),
  'Given the tech''s job on the way, when hand back runs as its core, then the answer and every write are the same as through the door'
);
select is(
  pg_temp.dry(null, pg_temp.close_core('c6', 'a1', 'done', pg_temp.money(), null)),
  pg_temp.dry(pg_temp.id('a1'), pg_temp.close_door('c6', 'done', pg_temp.money(), null)),
  'Given the tech''s arrived job, when close runs as its core, then the answer without the customer, the ledger line, notices and audit are the same as through the door'
);
select is(
  pg_temp.dry(null, pg_temp.close_core('c7', 'a0', 'done', pg_temp.money(), null)),
  pg_temp.dry(pg_temp.id('a0'), pg_temp.close_door('c7', 'done', pg_temp.money(), null)),
  'Given a tech''s accepted job, when the owner closes it early through the core, then it is the same as through the door'
);
select is(
  pg_temp.dry(null, pg_temp.close_core('c8', 'a1', 'customer_canceled', null, ' No one home ')),
  pg_temp.dry(pg_temp.id('a1'), pg_temp.close_door('c8', 'customer_canceled', null, ' No one home ')),
  'Given the tech''s job, when a customer canceled close runs as its core, then it is the same as through the door'
);

select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.move_core('c3', 'a3', 'on_the_way'))),
    pg_temp.word(pg_temp.try(pg_temp.back_core('c3', 'a0', 'Flat tire'))),
    pg_temp.word(pg_temp.try(pg_temp.close_core('c3', 'a3', 'done', pg_temp.money(), null))),
    pg_temp.word(pg_temp.try(pg_temp.accept_core('c3', 'a1')))],
  array['not_found', 'not_found', 'not_found', 'not_found'],
  'Given a person who does not hold the job or its offer, when their id is passed to a core, then the answer is not found, as through the door'
);
select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.move_core('c3', 'a1', 'done'))),
    pg_temp.word(pg_temp.try(pg_temp.back_core('c3', 'a1', '   '))),
    pg_temp.word(pg_temp.try(pg_temp.close_core('c6', 'a1', 'finished', null, null))),
    pg_temp.word(pg_temp.try(pg_temp.close_core('c6', 'a1', 'done', null, null)))],
  array['error 22023', 'error 22023', 'error 22023', 'error 22023'],
  'Given a bad status, reason, result or missing money, when a core gets it, then it refuses as the door does'
);

-- The percents before a close.
select is(
  array[
    pg_temp.dry(null, pg_temp.view_core('c6', 'a1', 'done')),
    pg_temp.dry(null, pg_temp.view_core('c7', 'a0', 'done')),
    pg_temp.dry(null, pg_temp.view_core('c7', 'a1', 'done')),
    pg_temp.dry(null, pg_temp.view_core('c6', 'a3', 'done')),
    pg_temp.dry(null, pg_temp.view_core('c6', 'a1', 'finished'))],
  array[
    pg_temp.dry(pg_temp.id('a1'), pg_temp.view_door('c6', 'done')),
    pg_temp.dry(pg_temp.id('a0'), pg_temp.view_door('c7', 'done')),
    pg_temp.dry(pg_temp.id('a1'), pg_temp.view_door('c7', 'done')),
    pg_temp.dry(pg_temp.id('a3'), pg_temp.view_door('c6', 'done')),
    pg_temp.dry(pg_temp.id('a1'), pg_temp.view_door('c6', 'finished'))],
  'Given a job ready to close, closed early, not ready, not theirs or with a bad result, when the percents are read by the core, then the answer is the same as through the door'
);
select is(
  (select array[a ->> 'outcome', right(a ->> 'tech_id', 2), a ->> 'business_percent']
     from pg_temp.try(pg_temp.view_core('c9', 'a9', 'done')) a),
  array['ready', 'a9', '40'],
  'Given a person with no membership who arrived at their job, when the core reads the percents, then they come back ready for the split'
);

-- A forgotten person (null). c0 has no tech: null must not count as its holder.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (pg_temp.id('c0'), pg_temp.biz(), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St, Austin', pg_temp.id('a0'));
insert into fixtures select id from audit.log;
create function pg_temp.no_person() returns table (statement text) language sql as $$
  select pg_temp.accept_core('c1', null)
  union all select format('select to_jsonb(dispatch.offer_as(%L, %L, null))', pg_temp.biz(), pg_temp.id('c1'))
  union all select pg_temp.move_core('c0', null, 'on_the_way')
  union all select pg_temp.back_core('c5', null, 'Flat tire')
  union all select format('select jobs.close_check_as(%L, %L, null, %L)', pg_temp.biz(), pg_temp.id('c0'), 'done')
  union all select pg_temp.view_core('c0', null, 'done')
  union all select pg_temp.close_core('c0', null, 'done', pg_temp.money(), null)
  union all select format('select jobs.give_to_as(%L, %L, %L, null)', pg_temp.id('c0'), pg_temp.id('a1'), '{new}')
  union all select format('select jobs.held_contact_as(%L, %L, null)', pg_temp.biz(), pg_temp.id('c6'))
  union all select format('select jobs.%s(j, null) from jobs.jobs j where j.id = %L', f, pg_temp.id('c6'))
    from unnest(array['job_answer_as', 'contact_seen_as']) f
  union all select format('select to_jsonb(jobs.customer_id_seen_as(j, null)) from jobs.jobs j where j.id = %L', pg_temp.id('c6'))
  union all select 'select to_jsonb(platform.act_as(null)::text)'
$$;
select pg_temp.mark();
select is(
  (select array_agg(statement || ' -> ' || coalesce(a ->> 'error', a::text))
     from (select statement, pg_temp.try(statement) a from pg_temp.no_person()) x
    where a ->> 'error' is distinct from '22004'),
  null,
  'Given no person is passed, when any core runs, then it refuses (22004), also for a job with no tech'
);
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a0'), 'role', 'authenticated')::text, true);
select is(
  (select array_agg(statement) from pg_temp.no_person()
    where pg_temp.try(statement) ->> 'error' is distinct from '22004') || pg_temp.actors(),
  null,
  'Given no person is passed and there is a caller, when any core runs, then it refuses and nothing is logged as the caller'
);
select pg_temp.no_caller();

-- The person, not the caller: Bob's claims are set, Ann's and Pat's ids are passed.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('b0'), 'role', 'authenticated')::text, true);
select pg_temp.mark();
select is(
  array[pg_temp.word(pg_temp.try(pg_temp.move_core('d5', 'a1', 'on_the_way'))), pg_temp.last_by('d5')]
    || pg_temp.actors(),
  array['moved', 'a1', 'a1'],
  'Given another person''s claims, when a core moves a job, then the event and the audit log name the person passed to the core'
);
select pg_temp.no_caller();

select pg_temp.mark();
select is(
  array[pg_temp.word(pg_temp.try(pg_temp.accept_core('c2', 'a9'))), pg_temp.last_by('c2')]
    || pg_temp.actors(),
  array['accepted', 'a9', 'a9'],
  'Given a person with no membership and an open offer, when accept runs as its core, then the job is theirs and events and audit name them'
);
select is(
  (select array[a #>> '{job,address}', a #>> '{customer,name}', a #>> '{customer,phone}']
     from pg_temp.try(pg_temp.accept_core('c2', 'a9')) a),
  array['1 Main St, Austin', 'Carla', '+15551112222'],
  'Given a person with no membership who holds the job, when who sees the customer is asked by the core, then they get the address and who to call'
);
select pg_temp.mark();
select is(
  array[pg_temp.word(pg_temp.try(pg_temp.move_core('c2', 'a9', 'on_the_way'))),
        pg_temp.word(pg_temp.try(pg_temp.back_core('c2', 'a9', 'Flat tire'))), pg_temp.last_by('c2')]
    || pg_temp.actors(),
  array['moved', 'handed_back', 'a9', 'a9'],
  'Given a person with no membership, when they move and hand back their job through the cores, then events and audit name them'
);
select pg_temp.mark();
create temp table pat_close as
  select pg_temp.try(pg_temp.close_core('c9', 'a9', 'done', pg_temp.money(), null)) as a;
select is(
  (select array[pg_temp.word(p.a), right(j.closed_by::text, 2), right(e.tech_id::text, 2),
                right(e.created_by::text, 2), pg_temp.last_by('c9'), p.a #>> '{job,address}']
     from pat_close p
     join jobs.jobs j on j.id = pg_temp.id('c9')
     left join ledger.entries e on e.job_id = j.id) || pg_temp.actors(),
  array['closed', 'a9', 'a9', 'a9', 'a9', '', 'a9'],
  'Given a person with no membership, when close runs as its core, then closer, ledger line, event and audit name them and the answer holds no address'
);

select pg_temp.mark();
create temp table first_core as select pg_temp.word(pg_temp.try(pg_temp.move_core('d6', 'a1', 'on_the_way'))) as w;
select pg_temp.mark();
update jobs.jobs set notes = 'Later change' where id = pg_temp.id('d6');
select is(
  (select array[w] from first_core) || pg_temp.actors(),
  array['moved', 'nobody'],
  'Given a core ran earlier in a transaction, when a later write has no caller, then the audit log does not name the core''s person'
);

-- A ledger move that does not match the shares: refused after the job is saved, inside try's savepoint.
select pg_temp.mark();
create temp table failed_core as
  select pg_temp.word(pg_temp.try(pg_temp.close_core('d4', 'a1', 'done',
    pg_temp.money() || '{"balance_change_cents": 1}', null))) as w;
update jobs.jobs set notes = 'After an error' where id = pg_temp.id('d4');
select is(
  (select array[w] from failed_core) || pg_temp.actors(),
  array['error 22023', 'nobody'],
  'Given a core fails after its first write and the error is caught, when a later write has no caller, then the audit log does not name the core''s person'
);

-- Nobody but a core says who acts.
select is(
  (select array_agg(format('%s %s', r, what) order by 1)
     from unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r
    cross join lateral (
      select p from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
       where has_table_privilege(r, 'platform.acting_person', p)
      union all
      select f from unnest(array['platform.act_as(uuid)', 'platform.stop_acting()', 'platform.acting_user_id()']) f
       where has_function_privilege(r, f, 'EXECUTE')) x(what)),
  null,
  'Given the person a core acts for, when grants are checked, then no app role can read it, write it or run the functions that set and read it'
);
-- As a role: tries each way to name Bob, then answers the SQLSTATEs.
create function pg_temp.forge(who text) returns text[] language plpgsql as $$
declare
  answers text[] := '{}';
  way text;
begin
  execute format('set local role %I', who);
  foreach way in array array[
    $q$select platform.act_as('00000000-0000-0000-0000-0000000662b0')$q$,
    $q$insert into platform.acting_person values (pg_current_xact_id(), '00000000-0000-0000-0000-0000000662b0')$q$] loop
    begin
      execute way;
      answers := answers || 'ok';
    exception when others then
      answers := answers || sqlstate::text;
    end;
  end loop;
  reset role;
  return answers;
end
$$;
select pg_temp.mark();
create temp table forged as
  select pg_temp.forge('service_role') || pg_temp.forge('jovi_api') as answers;
select pg_temp.as_caller(pg_temp.id('a0'));
select pg_temp.try(pg_temp.move_door('d1', 'on_the_way'));
select pg_temp.no_caller();
select is(
  (select answers from forged) || pg_temp.actors() || pg_temp.last_by('d1'),
  array['42501', '42501', '42501', '42501', 'a0', 'a0'],
  'Given the API role and service_role try to name another person, when the caller then moves a job, then the tries are refused and the audit log and the event name the caller'
);

create function pg_temp.sees(n text, who text, see uuid[] default '{}') returns text language plpgsql as $$
declare
  answer boolean;
begin
  execute 'select jobs.sees_customer_as(j, $1, $2) from jobs.jobs j where j.id = $3'
    into answer using pg_temp.id(who), see, pg_temp.id(n);
  return answer::text;
exception when others then
  return 'error ' || sqlstate;
end
$$;
select is(
  array[pg_temp.sees('d1', 'a1'), pg_temp.sees('d1', 'a3'), pg_temp.sees('d2', 'a3'),
        pg_temp.sees('d2', 'a3', array[pg_temp.biz()])],
  array['true', 'false', 'false', 'true'],
  'Given who sees the customer as a core, when it is asked for a person, then the holder sees an active job only and whoever sees customers sees it always'
);

-- The door today (green): what no other test proves -------------------------------------------

select pg_temp.as_caller(pg_temp.id('b0'));
select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.move_door('d1', 'done'))),
    pg_temp.word(pg_temp.try(pg_temp.back_door('d1', ''))),
    pg_temp.word(pg_temp.try(pg_temp.close_door('d1', 'finished', null, null)))],
  array['error 42501', 'error 42501', 'error 42501'],
  'Given a caller with no right in the business, when the value is also bad, then status, hand back and close refuse the caller first (42501)'
);
select pg_temp.as_caller(pg_temp.id('a1'));
select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.move_door('ff', 'done'))),
    pg_temp.word(pg_temp.try(pg_temp.move_door('ff', null))),
    pg_temp.word(pg_temp.try(pg_temp.back_door('ff', ''))),
    pg_temp.word(pg_temp.try(pg_temp.back_door('ff', null))),
    pg_temp.word(pg_temp.try(pg_temp.close_door('ff', 'finished', null, null)))],
  array['error 22023', 'error 22023', 'error 22023', 'error 22023', 'error 22023'],
  'Given a job that is not there, when the value is bad, then status, hand back and close refuse the value before looking for the job'
);
select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.back_door('d2', 'Flat tire'))),
    pg_temp.word(pg_temp.try(pg_temp.close_door('d2', 'done', pg_temp.money(), null))),
    pg_temp.word(pg_temp.try(pg_temp.move_door('d2', 'arrived')))],
  array['not_found', 'not_found', 'not_found'],
  'Given another tech''s done job, when a tech acts on it, then the answer is not found, never illegal'
);
select pg_temp.as_caller(pg_temp.id('a3'));
select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.close_door('d2', 'done', null, 'x'))),
    pg_temp.word(pg_temp.try(pg_temp.close_door('d2', 'customer_canceled', pg_temp.money(), null)))],
  array['illegal', 'illegal'],
  'Given a done job, when its tech closes it with wrong money or reason, then the answer is illegal before the money is checked'
);
select pg_temp.as_caller(pg_temp.id('a1'));
select is(
  array[
    pg_temp.word(pg_temp.try(pg_temp.close_door('d4', 'done', pg_temp.money(), 'x'))),
    pg_temp.word(pg_temp.try(pg_temp.close_door('d4', 'customer_canceled', pg_temp.money(), 'x'))),
    pg_temp.word(pg_temp.try(pg_temp.move_door('d3', 'on_the_way'))),
    pg_temp.word(pg_temp.try(pg_temp.back_door('d3', 'Flat tire')))],
  array['error 22023', 'error 22023', 'not_found', 'not_found'],
  'Given done with a reason or canceled with money, when close runs, then it refuses; a deleted job is not found by status and hand back'
);

select pg_temp.mark();
select pg_temp.try(pg_temp.accept_door('c1'));
reset role;
select is(
  pg_temp.actors() || pg_temp.last_by('c1'),
  array['a1', 'a1'],
  'Given accept through the door, when it saves, then the audit log and the event name the caller'
);
select pg_temp.as_caller(pg_temp.id('a1'));
select pg_temp.mark();
select pg_temp.try(pg_temp.move_door('c3', 'on_the_way'));
reset role;
select is(
  pg_temp.actors() || pg_temp.last_by('c3'),
  array['a1', 'a1'],
  'Given status through the door, when it saves, then the audit log and the event name the caller'
);
select pg_temp.as_caller(pg_temp.id('a1'));
select pg_temp.mark();
select pg_temp.try(pg_temp.back_door('c5', '  Flat tire  '));
reset role;
select is(
  pg_temp.actors() || (select reason from dispatch.hand_backs where job_id = pg_temp.id('c5')),
  array['a1', 'Flat tire'],
  'Given hand back through the door, when it saves, then the audit log names the caller and the reason is trimmed'
);
select pg_temp.as_caller(pg_temp.id('a0'));
select pg_temp.mark();
select pg_temp.try(pg_temp.close_door('c6', 'done', pg_temp.money(), null));
reset role;
select is(
  pg_temp.actors() || (select array[right(tech_id::text, 2), right(created_by::text, 2)]
                         from ledger.entries where job_id = pg_temp.id('c6')),
  array['a0', 'a1', 'a0'],
  'Given the owner closes a tech''s job through the door, when it saves, then the audit log and the ledger line''s maker name the owner and the line is the tech''s'
);

select * from finish();
rollback;
