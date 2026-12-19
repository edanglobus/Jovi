-- B127 acceptance "Planning and sweep", "Email" and "Permissions" (database side): the done-event
-- trigger, messaging.review_requests, the sweep and its cron job, messaging.review_request_email
-- and the Place ID column on identity.businesses.
-- Spec: agent-os/specs/2026-12-19-0215-review-request-email
-- The API closes jobs as jobs.close_job under the role jovi_api with the caller's claims, and
-- reads messaging.review_request_email with no caller (asSystem). The cron job runs the sweep as
-- the database owner. Every statement that touches a new object goes through pg_temp.answer or
-- pg_temp.run, so one red line does not stop the rest of the plan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000001270' || s)::uuid
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too).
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

-- Runs a statement: 'ok', or the SQLSTATE it fails with.
create function pg_temp.run(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- Fixtures, as the database owner. Olive owns Lock Pros (address, Place ID); Dani Rosen and a
-- tech with no saved name are its techs. Bob owns Bob Locks (no Place ID). Gone Locks (with a
-- Place ID) is removed later.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550127010', now()),
  (pg_temp.id('a1'), '+15550127011', now()),
  (pg_temp.id('a2'), '+15550127012', now()),
  (pg_temp.id('b0'), '+15550127020', now()),
  (pg_temp.id('c0'), '+15550127030', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550127010', 'Olive Stone'),
  (pg_temp.id('a1'), '+15550127011', 'Dani Rosen'),
  (pg_temp.id('a2'), '+15550127012', null),
  (pg_temp.id('b0'), '+15550127020', 'Bob'),
  (pg_temp.id('c0'), '+15550127030', 'Cy');
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent, address_street,
                                 address_unit, address_city, address_region, address_postal_code,
                                 address_country) values
  (pg_temp.id('0a'), 'Lock Pros', '+15125550100', 'America/Chicago', 40, '412 7th St', 'Suite 2',
   'Austin', 'TX', '78701', 'US'),
  (pg_temp.id('0b'), 'Bob Locks', '+15125550200', 'America/Chicago', 35, '9 Elm St', null,
   'Austin', 'TX', '78703', 'US'),
  (pg_temp.id('0c'), 'Gone Locks', '+15125550300', 'America/Chicago', 35, '1 Old Rd', null,
   'Austin', 'TX', '78702', 'US');
create temp table fixture_steps (step text primary key, state text);
insert into fixture_steps values
  ('place_ids', pg_temp.run(format(
     'update identity.businesses set google_place_id = case id when %L then %L when %L then %L end
       where id in (%L, %L)',
     pg_temp.id('0a'), 'ChIJabc-123_x', pg_temp.id('0c'), 'ChIJgone_1',
     pg_temp.id('0a'), pg_temp.id('0c'))));
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner'),
  (pg_temp.id('cd'), pg_temp.id('0c'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0c'), pg_temp.id('cd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null, true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), 40, true),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null, true),
  (pg_temp.id('0c'), pg_temp.id('c0'), pg_temp.id('cd'), null, true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'lockout', 'Lockout', 'key', 30),
  (pg_temp.id('e2'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e3'), pg_temp.id('0c'), 'rekey', 'Rekey', 'key', 60);
-- Maria has an email; a customer with no email; Sue unsubscribed from Lock Pros; Nia's email is
-- erased after the close; Ella is Bob's, Gus is Gone's.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551270001', 'Maria Garcia', '1 Main St', 3, 'maria@example.com'),
  (pg_temp.id('f2'), pg_temp.id('0a'), '+15551270002', null, '2 Main St', 1, null),
  (pg_temp.id('f3'), pg_temp.id('0a'), '+15551270003', 'Sue', '3 Main St', 1, 'sue@example.com'),
  (pg_temp.id('f4'), pg_temp.id('0b'), '+15551270004', 'Ella', '9 Elm St', 1, 'ella@example.com'),
  (pg_temp.id('f5'), pg_temp.id('0c'), '+15551270005', 'Gus', '1 Old Rd', 1, 'gus@example.com'),
  (pg_temp.id('f6'), pg_temp.id('0a'), '+15551270006', 'Nia', '6 Main St', 1, 'nia@example.com');

-- Lock Pros jobs, arrived, Dani's for Maria unless named: c3 the nameless tech's for the customer
-- with no email, c4 Sue's, d9 Nia's. c5 is canceled, c6 stays arrived, c7 is deleted later, d2,
-- d3 and d8 get a close time set by hand. 5a-5c are for the sweep. b1 is Bob's, 91 Gone's.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  select pg_temp.id(n), pg_temp.id('0a'),
         case n when 'c3' then pg_temp.id('f2') when 'c4' then pg_temp.id('f3')
                when 'd9' then pg_temp.id('f6') else pg_temp.id('f1') end,
         pg_temp.id('e1'), '1 Main St', pg_temp.id('a0'), 'arrived',
         case n when 'c3' then pg_temp.id('a2') else pg_temp.id('a1') end
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'd2', 'd3', 'd8', 'd9', '5a',
                      '5b', '5c']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  (pg_temp.id('b1'), pg_temp.id('0b'), pg_temp.id('f4'), pg_temp.id('e2'), '9 Elm St',
   pg_temp.id('b0'), 'arrived', pg_temp.id('b0')),
  (pg_temp.id('91'), pg_temp.id('0c'), pg_temp.id('f5'), pg_temp.id('e3'), '1 Old Rd',
   pg_temp.id('c0'), 'arrived', pg_temp.id('c0'));

grant usage on schema extensions to jovi_api, authenticated, anon;

-- Runs as the API for one caller (null: no caller, like asSystem).
create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    coalesce(json_build_object('sub', person, 'role', 'authenticated')::text, ''), true);
  execute 'set local role jovi_api';
end
$$;

-- Money as the API sends it for a $370.00 cash job at 40%.
create function pg_temp.money() returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', 37000, 'parts', '[]'::jsonb, 'payment_method', 'cash', 'paid_to', 'tech',
    'tech_percent', 40, 'tech_share_cents', 14800, 'business_share_cents', 22200,
    'balance_change_cents', -22200)
$$;

-- Closes a job done (or customer canceled) as the current caller.
create function pg_temp.done(n text, business text default '0a') returns jsonb language sql as $$
  select jobs.close_job(pg_temp.id(business), pg_temp.id(n), 'done', pg_temp.money(), null)
$$;
create function pg_temp.cancel(n text) returns jsonb language sql as $$
  select jobs.close_job(pg_temp.id('0a'), pg_temp.id(n), 'customer_canceled', null, 'No one home')
$$;

-- The job's review_requests rows (as the database owner).
create function pg_temp.planned(n text) returns jsonb language sql as $$
  select pg_temp.answer(format(
    $q$select coalesce(jsonb_agg(jsonb_build_object(
              'business', r.business_id, 'job', r.job_id,
              'closed_at_is_close', r.closed_at = (select j.closed_at from jobs.jobs j
                                                    where j.id = r.job_id),
              'queued', r.queued_at is not null)), '[]'::jsonb)
         from messaging.review_requests r where r.job_id = %L$q$, pg_temp.id(n)))
$$;

-- ReviewRequestDue outbox rows of a job (as the database owner).
create function pg_temp.due_rows(n text) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('business', o.business_id, 'payload', o.payload)),
                  '[]'::jsonb)
    from platform.outbox o
   where o.name = 'ReviewRequestDue' and o.payload ->> 'jobId' = pg_temp.id(n)::text
$$;

-- Moves a planned row's close time back (as the database owner).
create function pg_temp.closed_ago(n text, ago interval) returns text language sql as $$
  select pg_temp.run(format(
    'update messaging.review_requests set closed_at = now() - %L::interval where job_id = %L',
    ago, pg_temp.id(n)))
$$;

-- One sweep, as the cron job runs it (the database owner, no caller).
create function pg_temp.sweep() returns jsonb language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return pg_temp.answer('select to_jsonb(messaging.sweep_review_requests())');
end
$$;

-- messaging.review_request_email for (business, job), as the API with no caller.
create function pg_temp.email(business text, n text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform pg_temp.as_api(null);
  result := pg_temp.answer(format('select messaging.review_request_email(%L, %L)',
                                  pg_temp.id(business), pg_temp.id(n)));
  reset role;
  return result;
end
$$;

-- Planning and sweep

select pg_temp.as_api(pg_temp.id('a1'));
create temp table c1_close on commit drop as select pg_temp.done('c1') as answer;
reset role;
select is(
  jsonb_build_object('closed', (select answer ->> 'outcome' from c1_close),
                     'planned', pg_temp.planned('c1')),
  jsonb_build_object('closed', 'closed',
                     'planned', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'), 'job', pg_temp.id('c1'),
                       'closed_at_is_close', true, 'queued', false))),
  'Given an arrived job, when it is closed done, then one messaging.review_requests row is written with the job''s business, job and close time, not yet queued'
);

select pg_temp.as_api(pg_temp.id('a1'));
create temp table c5_cancel on commit drop as select pg_temp.cancel('c5') as answer;
reset role;
select is(
  jsonb_build_object('closed', (select answer ->> 'outcome' from c5_cancel),
                     'planned', pg_temp.planned('c5')),
  '{"closed": "closed", "planned": []}'::jsonb,
  'Given a job, when it is closed as customer canceled, then no review_requests row is written'
);

-- The rest of the closes: c2 by the owner, c3 by the nameless tech, then Dani's.
select pg_temp.as_api(pg_temp.id('a0'));
create temp table closes on commit drop as select pg_temp.done('c2') ->> 'outcome' as outcome;
select pg_temp.as_api(pg_temp.id('a2'));
insert into closes select pg_temp.done('c3') ->> 'outcome';
select pg_temp.as_api(pg_temp.id('a1'));
insert into closes select pg_temp.done(n) ->> 'outcome'
  from unnest(array['c4', 'c7', 'd2', 'd3', 'd8', 'd9', '5a', '5b', '5c']) n;
select pg_temp.as_api(pg_temp.id('b0'));
insert into closes select pg_temp.done('b1', '0b') ->> 'outcome';
select pg_temp.as_api(pg_temp.id('c0'));
insert into closes select pg_temp.done('91', '0c') ->> 'outcome';
select pg_temp.as_api(null);
select messaging.unsubscribe_email(pg_temp.id('0a'), 'sue@example.com') ->> 'outcome' as unsubscribe;
reset role;
select set_config('request.jwt.claims', '', true);

-- 5a closed 2 h 1 min ago, 5b 1 h 59 min ago, 5c 25 h ago (never queued).
insert into fixture_steps values
  ('5a', pg_temp.closed_ago('5a', '2 hours 1 minute')),
  ('5b', pg_temp.closed_ago('5b', '1 hour 59 minutes')),
  ('5c', pg_temp.closed_ago('5c', '25 hours'));
create temp table answers (name text primary key, answer jsonb);
insert into answers values ('first', pg_temp.sweep());

select is(
  jsonb_build_object('answer', (select answer from answers where name = 'first'),
                     'rows', pg_temp.due_rows('5a'),
                     'queued', pg_temp.planned('5a') -> 0 -> 'queued'),
  jsonb_build_object('answer', 1,
                     'rows', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'),
                       'payload', jsonb_build_object('jobId', pg_temp.id('5a')))),
                     'queued', true),
  'Given a done job closed 2 hours and 1 minute ago, when messaging.sweep_review_requests runs, then one ReviewRequestDue outbox row is written with the job''s business and payload {jobId}, the row is marked queued, and it answers 1'
);

select is(
  jsonb_build_object('rows', pg_temp.due_rows('5b'), 'planned', pg_temp.planned('5b')),
  jsonb_build_object('rows', '[]'::jsonb,
                     'planned', jsonb_build_array(jsonb_build_object(
                       'business', pg_temp.id('0a'), 'job', pg_temp.id('5b'),
                       'closed_at_is_close', false, 'queued', false))),
  'Given a done job closed 1 hour and 59 minutes ago, when the sweep runs, then no outbox row is written and the row stays not queued'
);

select is(
  jsonb_build_object('rows', pg_temp.due_rows('5c'),
                     'queued', pg_temp.planned('5c') -> 0 -> 'queued'),
  '{"rows": [], "queued": false}'::jsonb,
  'Given a done job closed more than 24 hours ago and never queued, when the sweep runs, then no outbox row is written'
);

insert into answers values ('again', pg_temp.sweep());
select is(
  jsonb_build_object('answer', (select answer from answers where name = 'again'),
                     'rows', jsonb_array_length(pg_temp.due_rows('5a'))),
  '{"answer": 0, "rows": 1}'::jsonb,
  'Given a row already queued, when the sweep runs again, then no second outbox row is written (safe to repeat)'
);

-- 205 due rows, closed 3 h + 1..205 min ago (minute 205 is the oldest). Planned by hand: the
-- trigger is checked above.
create temp table bulk on commit drop as
  select gen_random_uuid() as job_id, n as minutes from generate_series(1, 205) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
  select b.job_id, pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '1 Main St',
         pg_temp.id('a0'), 'arrived', pg_temp.id('a1')
    from bulk b;
insert into fixture_steps values ('bulk', pg_temp.run(
  $$insert into messaging.review_requests (business_id, job_id, closed_at)
    select '00000000-0000-0000-0000-00000012700a', b.job_id,
           now() - interval '3 hours' - make_interval(mins => b.minutes)
      from bulk b$$));
insert into answers values ('bulk_first', pg_temp.sweep());
insert into answers values ('bulk_left', pg_temp.answer(
  $$select coalesce(jsonb_agg(b.minutes order by b.minutes), '[]'::jsonb)
      from bulk b join messaging.review_requests r on r.job_id = b.job_id
     where r.queued_at is null$$));
insert into answers values ('bulk_second', pg_temp.sweep());
select is(
  jsonb_build_object(
    'planned', (select state from fixture_steps where step = 'bulk'),
    'first', (select answer from answers where name = 'bulk_first'),
    'left', (select answer from answers where name = 'bulk_left'),
    'second', (select answer from answers where name = 'bulk_second'),
    'outbox', (select count(*) from platform.outbox o
                where o.name = 'ReviewRequestDue'
                  and (o.payload ->> 'jobId')::uuid in (select job_id from bulk))),
  '{"planned": "ok", "first": 200, "left": [1, 2, 3, 4, 5], "second": 5, "outbox": 205}'::jsonb,
  'Given more than 200 due rows, when the sweep runs once, then it queues the 200 oldest and the rest on the next run'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job
     where jobname = 'queue-review-requests'$$,
  $$values ('queue-review-requests', '5-55/10 * * * *', 'select messaging.sweep_review_requests()')$$,
  'Given the migrations ran, when cron.job is read, then ''queue-review-requests'' runs ''select messaging.sweep_review_requests()'' every 10 minutes'
);

-- Email facts

-- Nia's email is erased after the close; c7 is deleted; Gone Locks is removed. d2 closed 25 h
-- ago, d3 23 h ago, d8 has no close time: the closed-money lock refuses a new closed_at, so
-- triggers are off for this one change (rolled back with the test).
update customers.customers set email = null where id = pg_temp.id('f6');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('c7');
update identity.businesses set deleted_at = now() where id = pg_temp.id('0c');
set local session_replication_role = replica;
update jobs.jobs set closed_at = now() - interval '25 hours' where id = pg_temp.id('d2');
update jobs.jobs set closed_at = now() - interval '23 hours' where id = pg_temp.id('d3');
update jobs.jobs set closed_at = null where id = pg_temp.id('d8');
set local session_replication_role = origin;

select is(
  pg_temp.email('0a', 'c1'),
  jsonb_build_object('outcome', 'send', 'to', 'maria@example.com', 'name', 'Lock Pros',
                     'suppressed', false, 'placeId', 'ChIJabc-123_x',
                     'address', '{"street": "412 7th St", "unit": "Suite 2", "city": "Austin",
                                  "region": "TX", "postal_code": "78701", "country": "US"}'::jsonb),
  'Given a customer with an email, a done job in business "Lock Pros" with Place ID "ChIJabc-123_x", when messaging.review_request_email is called, then it answers send with the address, the business name and postal address, not suppressed, and the Place ID'
);

select is(
  jsonb_build_array(pg_temp.email('0a', 'c3'), pg_temp.email('0a', 'd9')),
  '[{"outcome": "skipped", "reason": "no_email"},
    {"outcome": "skipped", "reason": "no_email"}]'::jsonb,
  'Given a customer with no email (or erased since the close), when ReviewRequestDue is delivered, then nothing is sent (skipped, no_email)'
);

select is(
  (select jsonb_build_object('outcome', a ->> 'outcome', 'to', a ->> 'to',
                             'suppressed', a -> 'suppressed')
     from pg_temp.email('0a', 'c4') a),
  '{"outcome": "send", "to": "sue@example.com", "suppressed": true}'::jsonb,
  'Given an address on the business''s unsubscribe list, when messaging.review_request_email is called, then it answers send with suppressed true (the API skips it as suppressed)'
);

select is(
  pg_temp.email('0b', 'b1'),
  '{"outcome": "skipped", "reason": "no_place_id"}'::jsonb,
  'Given a business with no Place ID, when ReviewRequestDue is delivered, then nothing is sent (skipped, no_place_id)'
);

select is(
  jsonb_build_array(pg_temp.email('0a', 'c7'), pg_temp.email('0c', '91'),
                    pg_temp.email('0a', 'c5'), pg_temp.email('0a', 'c6')),
  '[{"outcome": "skipped", "reason": "not_found"}, {"outcome": "skipped", "reason": "not_found"},
    {"outcome": "skipped", "reason": "not_found"}, {"outcome": "skipped", "reason": "not_found"}]'::jsonb,
  'Given a deleted job or a removed business (or a canceled job, or one not yet done), when ReviewRequestDue is delivered, then nothing is sent (skipped, not_found)'
);

select is(
  jsonb_build_array(pg_temp.email('0a', 'd2'), pg_temp.email('0a', 'd8'),
                    pg_temp.email('0a', 'd3') ->> 'outcome'),
  '[{"outcome": "skipped", "reason": "too_late"}, {"outcome": "skipped", "reason": "too_late"},
    "send"]'::jsonb,
  'Given a job closed more than 24 hours ago (or with no close time), when messaging.review_request_email is called, then it answers skipped too_late (23 hours ago still sends)'
);

select is(
  array[pg_temp.run(format('update identity.businesses set google_place_id = %L where id = %L',
                           'ChIJ abc', pg_temp.id('0b'))),
        pg_temp.run(format('update identity.businesses set google_place_id = %L where id = %L',
                           'ChIJ/abc?x=1', pg_temp.id('0b'))),
        pg_temp.run(format('update identity.businesses set google_place_id = %L where id = %L',
                           '', pg_temp.id('0b'))),
        pg_temp.run(format('update identity.businesses set google_place_id = %L where id = %L',
                           repeat('a', 256), pg_temp.id('0b'))),
        (select state from fixture_steps where step = 'place_ids')],
  array['23514', '23514', '23514', '23514', 'ok'],
  'Given a Place ID that is not URL safe, when it is saved on identity.businesses, then it is refused (check violation)'
);

select is(
  pg_temp.answer($$select to_jsonb(array_agg(column_name || ':' || personal order by column_name))
                     from audit.columns
                    where table_name = 'identity.businesses' and column_name = 'google_place_id'$$),
  '["google_place_id:false"]'::jsonb,
  'Given identity.businesses, when the audit column list is read, then google_place_id is listed, not personal'
);

select is(
  jsonb_build_object(
    'columns', pg_temp.answer($$select to_jsonb(array_agg(column_name || ':' || personal
                                                          order by column_name))
                                  from audit.columns
                                 where table_name = 'messaging.review_requests'$$),
    'audit_trigger', exists (select 1 from pg_trigger t
                              where t.tgrelid = to_regclass('messaging.review_requests')
                                and t.tgname = 'audit')),
  '{"columns": ["business_id:false", "closed_at:false", "created_at:false", "id:false",
                "job_id:false", "queued_at:false"], "audit_trigger": true}'::jsonb,
  'Given messaging.review_requests, when the audit lists are read, then every column is listed (none personal) and the audit trigger is on'
);

-- Permissions

select is(
  pg_temp.email('0a', 'b1'),
  '{"outcome": "skipped", "reason": "not_found"}'::jsonb,
  'Given a ReviewRequestDue of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)'
);

select is(
  jsonb_build_object('closes', (select jsonb_agg(outcome) from closes),
                     'outcome', pg_temp.email('0a', 'c2') ->> 'outcome',
                     'by_owner', pg_temp.email('0a', 'c2')),
  jsonb_build_object('closes', '["closed", "closed", "closed", "closed", "closed", "closed",
                                 "closed", "closed", "closed", "closed", "closed", "closed",
                                 "closed"]'::jsonb,
                     'outcome', 'send',
                     'by_owner', pg_temp.email('0a', 'c1')),
  'Given the tech or the owner closed the job, when ReviewRequestDue is delivered, then the same email goes (the business sends it, not the person)'
);

-- Reads a table as a role: the number of rows seen, or the SQLSTATE it is refused with.
create function pg_temp.read_as(r text, statement text) returns text language plpgsql as $$
declare
  seen bigint;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a0'), 'business_id', pg_temp.id('0a'),
                      'permissions', (select json_agg(key) from identity.permissions),
                      'role', r)::text, true);
  execute format('set local role %I', r);
  execute statement into seen;
  reset role;
  return seen::text;
exception when others then
  reset role;
  return sqlstate;
end
$$;
select is(
  jsonb_build_object(
    'rls', (select c.relrowsecurity from pg_class c
             where c.oid = to_regclass('messaging.review_requests')),
    'business_id', (select a.attnotnull from pg_attribute a
                     where a.attrelid = to_regclass('messaging.review_requests')
                       and a.attname = 'business_id' and not a.attisdropped),
    'authenticated', pg_temp.read_as('authenticated',
                                     'select count(*) from messaging.review_requests'),
    'anon', pg_temp.read_as('anon', 'select count(*) from messaging.review_requests')),
  '{"rls": true, "business_id": true, "authenticated": "42501", "anon": "42501"}'::jsonb,
  'Given roles authenticated and anon, when they read messaging.review_requests, then they get no rows of any business (RLS on, no grant)'
);

select is(
  jsonb_build_object(
    'sweep_review_requests', pg_temp.runners('messaging.sweep_review_requests()'),
    'plan_review_request',
      pg_temp.runners('messaging.plan_review_request(uuid,uuid,timestamp with time zone)'),
    'business_place_id', pg_temp.runners('identity.business_place_id(uuid)'),
    'jobs_plan_review_request', pg_temp.runners('jobs.plan_review_request()')),
  '{"sweep_review_requests": [], "plan_review_request": [], "business_place_id": [],
    "jobs_plan_review_request": []}'::jsonb,
  'Given roles authenticated, anon, service_role and jovi_api, when they call messaging.sweep_review_requests, messaging.plan_review_request or identity.business_place_id, then they are refused'
);

select is(
  pg_temp.runners('messaging.review_request_email(uuid,uuid)'),
  array['jovi_api'],
  'Given roles authenticated, anon and service_role, when they call messaging.review_request_email, then they are refused; only jovi_api may call it'
);

select is(
  (select jsonb_agg(jsonb_build_object('name', t.tgname,
                                       'function', t.tgfoid::regprocedure::text))
     from pg_trigger t
    where t.tgrelid = 'jobs.job_events'::regclass and t.tgname = 'plan_review_request'),
  '[{"name": "plan_review_request", "function": "jobs.plan_review_request()"}]'::jsonb,
  'Given the done-event trigger on jobs.job_events, when it is looked up, then it is plan_review_request running jobs.plan_review_request()'
);

select * from finish();
rollback;
