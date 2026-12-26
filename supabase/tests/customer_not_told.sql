-- B686 acceptance "Saved with the move" and the database side of "Permissions": the mark that a move
-- on the way had no message (messaging.untold_moves), saved by the trigger jobs.queue_on_the_way and
-- settled by messaging.settle_on_the_way.
-- Spec: agent-os/specs/2026-12-26-0012-customer-not-told
-- What the API answers from it is in apps/api jobs/application/get-work.db.test.ts. Every call to a
-- new table or function goes through pg_temp.answer, so one red line does not stop the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000686' || s)::uuid
$$;

-- Fixtures, as the database owner. Olive owns Lock Pros (with an address), Dani is its tech. Bob
-- owns Bob Locks (no address) and works its job himself.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550686010', now()),
  (pg_temp.id('a1'), '+15550686011', now()),
  (pg_temp.id('b0'), '+15550686020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550686010', 'Olive'),
  (pg_temp.id('a1'), '+15550686011', 'Dani'),
  (pg_temp.id('b0'), '+15550686020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent, address_street,
                                 address_city, address_region, address_postal_code,
                                 address_country) values
  (pg_temp.id('0a'), 'Lock Pros', 'America/Chicago', 40, '412 7th St', 'Austin', 'TX', '78701', 'US'),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 35, null, null, null, null, null);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null, true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e2'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60);
-- Carla has an email, Nora has none, Sue unsubscribed from Lock Pros. Ella is Bob's, with an email.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15556860001', 'Carla', '1 Main St', 1, 'carla@example.com'),
  (pg_temp.id('f2'), pg_temp.id('0a'), '+15556860002', 'Nora', '2 Main St', 1, null),
  (pg_temp.id('f3'), pg_temp.id('0a'), '+15556860003', 'Sue', '3 Main St', 1, 'sue@example.com'),
  (pg_temp.id('f4'), pg_temp.id('0b'), '+15556860004', 'Ella', '9 Elm St', 1, 'ella@example.com');
-- Accepted jobs: c1 to c4 for Carla, d1 and d2 for Nora, d3 for Sue, b1 Bob's for Ella.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  select pg_temp.id(n), pg_temp.id('0a'), pg_temp.id(customer), pg_temp.id('e1'), '1 Main St',
         pg_temp.id('a0'), 'accepted', pg_temp.id('a1')
    from (values ('c1', 'f1'), ('c2', 'f1'), ('c3', 'f1'), ('c4', 'f1'),
                 ('d1', 'f2'), ('d2', 'f2'), ('d3', 'f3')) v(n, customer);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  values (pg_temp.id('b1'), pg_temp.id('0b'), pg_temp.id('f4'), pg_temp.id('e2'), '9 Elm St',
          pg_temp.id('b0'), 'accepted', pg_temp.id('b0'));

grant usage on schema extensions to jovi_api, authenticated, anon;

-- A statement's jsonb answer as the database owner, or {sqlstate} when it fails.
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- The same as `r` with `person` as the caller (null: no caller, like asSystem).
create function pg_temp.run_as(r text, person uuid, statement text) returns jsonb
language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute format('set local role %I', r);
  result := pg_temp.answer(statement);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return result;
end
$$;

-- Moves a job as `person` and answers the outcome.
create function pg_temp.move(n text, to_status text, person text default 'a1',
                             business text default '0a') returns text language sql as $$
  select coalesce(a ->> 'outcome', a ->> 'sqlstate')
    from pg_temp.run_as('jovi_api', pg_temp.id(person), format(
      'select jobs.move_status(%L, %L, %L, null, null, null)',
      pg_temp.id(business), pg_temp.id(n), to_status)) a
$$;

-- The job's newest event to this status.
create function pg_temp.event(n text, to_status text default 'on_the_way') returns uuid
language sql as $$
  select e.id from jobs.job_events e
   where e.job_id = pg_temp.id(n) and e.to_status = event.to_status order by e.seq desc limit 1
$$;

-- The job's marks: [{business, event, told}].
create function pg_temp.marks(n text) returns jsonb language sql as $$
  select pg_temp.answer(format(
    $q$select coalesce(jsonb_agg(jsonb_build_object('business', u.business_id, 'event', u.event_id,
                                                    'told', u.told_at is not null)), '[]'::jsonb)
         from messaging.untold_moves u where u.job_id = %L$q$, pg_temp.id(n)))
$$;
create function pg_temp.untold_mark(n text, business text default '0a') returns jsonb
language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'business', pg_temp.id(business), 'event', pg_temp.event(n), 'told', false))
$$;

-- How the job stands after a move: its status, its JobMovedOnTheWay rows and its marks.
create function pg_temp.after_move(n text) returns jsonb language sql as $$
  select jsonb_build_object(
    'status', (select status from jobs.jobs where id = pg_temp.id(n)),
    'outbox', (select count(*) from platform.outbox
                where name = 'JobMovedOnTheWay' and payload ->> 'jobId' = pg_temp.id(n)::text),
    'marks', pg_temp.marks(n))
$$;

-- messaging.settle_on_the_way as the API with no caller; 'ok' or the SQLSTATE.
create function pg_temp.settle(n text, event uuid, told boolean, business text default '0a',
                               person uuid default null) returns text language sql as $$
  select coalesce(a ->> 'sqlstate', 'ok')
    from pg_temp.run_as('jovi_api', person, format(
      $q$with done as materialized (select messaging.settle_on_the_way(%L, %L, %L, %L))
         select to_jsonb(count(*)) from done$q$,
      pg_temp.id(business), pg_temp.id(n), event, told)) a
$$;

-- messaging.is_untold as the database owner (only jobs asks it).
create function pg_temp.is_untold(n text) returns jsonb language sql as $$
  select pg_temp.answer(format('select to_jsonb(messaging.is_untold(%L, %L, %L))',
                               pg_temp.id('0a'), pg_temp.id(n), pg_temp.event(n)))
$$;

-- Which roles may run a function; null when it does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

select pg_temp.run_as('jovi_api', null, format(
  'select messaging.unsubscribe_email(%L, %L)', pg_temp.id('0a'), 'sue@example.com')) as unsubscribed;

-- Saved with the move. No listener runs here: what is saved was saved by the move itself.

create temp table moves on commit drop as
  select n, pg_temp.move(n, 'on_the_way') as outcome from unnest(array['c1', 'd1', 'd2', 'd3']) n;
insert into moves select 'b1', pg_temp.move('b1', 'on_the_way', 'b0', '0b');

select is(
  jsonb_build_object('moved', (select outcome from moves where n = 'd1')) || pg_temp.after_move('d1'),
  jsonb_build_object('moved', 'moved', 'status', 'on_the_way', 'outbox', 1,
                     'marks', pg_temp.untold_mark('d1')),
  'Given a customer with no email, when the job moves on the way, then the job is on the way and the move is marked untold in the same transaction'
);

select is(
  jsonb_build_object('unsubscribed', pg_temp.after_move('d3'), 'no_address', pg_temp.after_move('b1')),
  jsonb_build_object(
    'unsubscribed', jsonb_build_object('status', 'on_the_way', 'outbox', 1,
                                       'marks', pg_temp.untold_mark('d3')),
    'no_address', jsonb_build_object('status', 'on_the_way', 'outbox', 1,
                                     'marks', pg_temp.untold_mark('b1', '0b'))),
  'Given an unsubscribed customer, or a business with no postal address, when the job moves on the way, then the move is marked untold'
);

select is(
  pg_temp.after_move('c1'),
  '{"status": "on_the_way", "outbox": 1, "marks": []}'::jsonb,
  'Given a customer with an email who can get it, when the job moves on the way, then no mark is saved'
);

-- c1 has no mark yet: the listener's first tries fail, then one gets through.
create temp table settled on commit drop as
  select pg_temp.settle('c1', pg_temp.event('c1'), false) as first,
         pg_temp.settle('c1', pg_temp.event('c1'), false) as second;
select is(
  (select jsonb_build_object('answers', jsonb_build_array(first, second),
                             'marks', pg_temp.marks('c1'), 'untold', pg_temp.is_untold('c1'))
     from settled),
  jsonb_build_object('answers', '["ok", "ok"]'::jsonb, 'marks', pg_temp.untold_mark('c1'),
                     'untold', true),
  'Given `settle_on_the_way` with told false twice for one move, then one row is saved'
);

create temp table told on commit drop as
  select pg_temp.settle('c1', pg_temp.event('c1'), true) as answer;
select is(
  (select jsonb_build_object('answer', answer, 'told', pg_temp.marks('c1') -> 0 -> 'told',
                             'untold', pg_temp.is_untold('c1')) from told),
  '{"answer": "ok", "told": true, "untold": false}'::jsonb,
  'Given `settle_on_the_way` with told true after told false, then the move is not untold any more'
);

-- The same event again after a try got through, and this one fails.
create temp table told_then_failed on commit drop as
  select pg_temp.settle('c1', pg_temp.event('c1'), false) as answer;
select is(
  (select jsonb_build_object('answer', answer, 'marks', jsonb_array_length(pg_temp.marks('c1')),
                             'untold', pg_temp.is_untold('c1')) from told_then_failed),
  '{"answer": "ok", "marks": 1, "untold": false}'::jsonb,
  'Given `settle_on_the_way` with told false after told true, then a customer already told stays told'
);

-- c4 has no mark: the first try gets through, then the same event comes again and fails.
insert into moves select 'c4', pg_temp.move('c4', 'on_the_way');
create temp table told_first on commit drop as
  select pg_temp.settle('c4', pg_temp.event('c4'), true) as told,
         pg_temp.marks('c4') as marks;
create temp table told_first_then_failed on commit drop as
  select pg_temp.settle('c4', pg_temp.event('c4'), false) as answer;
select is(
  (select jsonb_build_object('answers', jsonb_build_array(f.told, l.answer),
                             'kept', f.marks -> 0 -> 'told',
                             'marks', jsonb_array_length(pg_temp.marks('c4')),
                             'untold', pg_temp.is_untold('c4'))
     from told_first f, told_first_then_failed l),
  '{"answers": ["ok", "ok"], "kept": true, "marks": 1, "untold": false}'::jsonb,
  'Given told true for a move with no mark, then it is saved as told, and a later told false does not make it untold'
);

-- c2 goes on the way with no mark. Each try names a real event that is not its own.
insert into moves select 'c2', pg_temp.move('c2', 'on_the_way');
create temp table odd_settles on commit drop as
  select jsonb_build_array(
    pg_temp.settle('c2', pg_temp.event('c2'), true, '0b'),
    pg_temp.settle('c2', pg_temp.event('c2', 'accepted'), true),
    pg_temp.settle('c2', pg_temp.event('d2'), false),
    pg_temp.settle('c2', pg_temp.event('d2'), true),
    pg_temp.settle('c2', pg_temp.event('b1'), false),
    pg_temp.settle('c2', pg_temp.event('c2'), false, '0b'),
    pg_temp.settle('d2', pg_temp.event('d2'), true, '0b'),
    pg_temp.settle('c2', pg_temp.event('c2', 'accepted'), false)) as answers;
select is(
  (select jsonb_build_object('answers', answers, 'c2', pg_temp.marks('c2'), 'd2', pg_temp.marks('d2'),
                             'b1', pg_temp.marks('b1')) from odd_settles),
  jsonb_build_object('answers', '["ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok"]'::jsonb, 'c2', '[]'::jsonb,
                     'd2', pg_temp.untold_mark('d2'), 'b1', pg_temp.untold_mark('b1', '0b')),
  'Given an event of another job or business, or one that is not a move on the way, then nothing is written, told true or false'
);

-- Permissions

select is(
  (select jsonb_object_agg(r || ' ' || what, pg_temp.run_as(r, pg_temp.id('a0'), statement) ->> 'sqlstate')
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r,
          (values ('reads', 'select to_jsonb(count(*)) from messaging.untold_moves'),
                  ('writes', 'with gone as (delete from messaging.untold_moves returning 1)
                              select to_jsonb(count(*)) from gone')) v(what, statement)),
  '{"anon reads": "42501", "anon writes": "42501", "authenticated reads": "42501",
    "authenticated writes": "42501", "jovi_api reads": "42501", "jovi_api writes": "42501",
    "service_role reads": "42501", "service_role writes": "42501"}'::jsonb,
  'Given `messaging.untold_moves`, then no role reads or writes it'
);

select is(
  jsonb_build_object(
    'runners', pg_temp.runners('messaging.settle_on_the_way(uuid,uuid,uuid,boolean)'),
    'with a caller', pg_temp.settle('c2', pg_temp.event('c2'), false, '0a', pg_temp.id('a0')),
    'marks', pg_temp.marks('c2')),
  '{"runners": ["jovi_api"], "with a caller": "42501", "marks": []}'::jsonb,
  'Given `messaging.untold_moves`, then `settle_on_the_way` runs only as `jovi_api` with no caller'
);

select is(
  jsonb_build_object('is_untold', pg_temp.runners('messaging.is_untold(uuid,uuid,uuid)'),
                     'customer_not_told', pg_temp.runners('jobs.customer_not_told(jobs.jobs)')),
  '{"is_untold": [], "customer_not_told": []}'::jsonb,
  'Given `messaging.untold_moves`, then the doors that say if a move is untold are granted to no one'
);

select is(
  jsonb_build_object(
    'rls', (select c.relrowsecurity from pg_class c
             where c.oid = to_regclass('messaging.untold_moves')),
    'columns', (select jsonb_agg(column_name || ':' || personal order by column_name)
                  from audit.columns where table_name = 'messaging.untold_moves'),
    'audit_trigger', exists (select 1 from pg_trigger t
                              where t.tgrelid = to_regclass('messaging.untold_moves')
                                and t.tgname = 'audit')),
  '{"rls": true, "columns": ["business_id:false", "created_at:false", "event_id:false", "id:false",
                             "job_id:false", "told_at:false"], "audit_trigger": true}'::jsonb,
  'Given `messaging.untold_moves`, then RLS is on, its writes are audited and nothing in it is personal'
);

-- Last, as it breaks the check for the rest of this transaction.
create or replace function messaging.on_the_way_email(business uuid, job uuid, event uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  raise exception 'the check is broken';
end
$$;
insert into moves select 'c3', pg_temp.move('c3', 'on_the_way');
select is(
  jsonb_build_object('moved', (select outcome from moves where n = 'c3')) || pg_temp.after_move('c3'),
  '{"moved": "moved", "status": "on_the_way", "outbox": 1, "marks": []}'::jsonb,
  'Given the check for the mark fails, when the job moves on the way, then the move and its `JobMovedOnTheWay` row are saved all the same'
);

select * from finish();
rollback;
