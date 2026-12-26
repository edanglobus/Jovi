-- B508 acceptance, database side: an owner closes a job as done from accepted or on the way.
-- Spec: agent-os/specs/2026-12-23-0951-owner-close-early. The money, retry and race lines are in
-- job-close.routes.db.test.ts: the API makes the split.
-- Calls go through pg_temp.run, which answers {error: sqlstate}, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000005080' || s)::uuid
$$;

-- Fixtures, as the database owner. Olive owns Key Pro (default 40%); Ann (35%) and Dan are its
-- techs; Vic sees every job but closes none. Bob owns Bob Locks and does its jobs himself.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15550508010', now()),
  (pg_temp.id('a1'), '+15550508011', now()),
  (pg_temp.id('a2'), '+15550508012', now()),
  (pg_temp.id('a3'), '+15550508013', now()),
  (pg_temp.id('b0'), '+15550508020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15550508010', 'Olive'),
  (pg_temp.id('a1'), '+15550508011', 'Ann'),
  (pg_temp.id('a2'), '+15550508012', 'Dan'),
  (pg_temp.id('a3'), '+15550508013', 'Vic'),
  (pg_temp.id('b0'), '+15550508020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('af'), pg_temp.id('0a'), 'viewer', 'Viewer'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all
  select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all
  select pg_temp.id('0a'), pg_temp.id('ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.id('0a'), pg_temp.id('af'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), null),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), 35),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), null),
  (pg_temp.id('0a'), pg_temp.id('a3'), pg_temp.id('af'), null),
  (pg_temp.id('0b'), pg_temp.id('b0'), pg_temp.id('bd'), null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('e2'), pg_temp.id('0b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15555080001', 'Carla', '1 Main St', 1, 'carla@example.com'),
  (pg_temp.id('f2'), pg_temp.id('0b'), '+15555080002', 'Ella', '9 Elm St', 1, null);

grant usage on schema extensions to jovi_api, service_role;

-- A new job, walked step by step by the database owner, so its events are the real ones.
create function pg_temp.make(n text, tech text, steps text[], business text default '0a',
                             start timestamptz default null) returns void language plpgsql as $$
declare
  s text;
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at)
  values (pg_temp.id(n), pg_temp.id(business),
          pg_temp.id(case business when '0a' then 'f1' else 'f2' end),
          pg_temp.id(case business when '0a' then 'e1' else 'e2' end), '1 Main St',
          pg_temp.id(case business when '0a' then 'a0' else 'b0' end), start);
  if tech is not null then
    update jobs.jobs set tech_id = pg_temp.id(tech) where id = pg_temp.id(n);
  end if;
  foreach s in array steps loop
    update jobs.jobs set status = s where id = pg_temp.id(n);
  end loop;
end
$$;

-- Runs a statement as the API for one person (null: no caller, like asSystem), as the database
-- owner after it. A failure answers {error: sqlstate} and undoes only itself.
create function pg_temp.run(person text, statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', coalesce(
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, ''), true);
  if person is null then
    perform set_config('request.jwt.claims', '', true);
  end if;
  execute 'set local role jovi_api';
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return answer;
end
$$;

-- $200.00 in cash at 35% with a $40.00 part the tech paid, as the API sends it.
create function pg_temp.done(person text, n text, business text default '0a') returns jsonb
language sql as $$
  select pg_temp.run(person, format('select jobs.close_job(%L, %L, ''done'', %L, null)',
    pg_temp.id(business), pg_temp.id(n), jsonb_build_object(
      'amount_cents', 20000,
      'parts', jsonb_build_array(jsonb_build_object('name', 'Cylinder', 'quantity', 1,
                                                    'cost_cents', 4000, 'paid_by', 'tech')),
      'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35, 'tech_share_cents', 9600,
      'business_share_cents', 10400, 'balance_change_cents', -10400)))
$$;
create function pg_temp.preview(person text, n text, business text default '0a') returns jsonb
language sql as $$
  select pg_temp.run(person, format('select ledger.close_preview_view(%L, %L)',
                                    pg_temp.id(business), pg_temp.id(n)))
$$;
-- The outcome, or the SQLSTATE of a refusal.
create function pg_temp.word(answer jsonb) returns text language sql as $$
  select coalesce(answer ->> 'outcome', answer ->> 'error')
$$;

create function pg_temp.status(n text) returns text language sql as $$
  select status from jobs.jobs where id = pg_temp.id(n)
$$;
-- Every status change of a job, oldest first, without the row its creation wrote.
create function pg_temp.steps(n text) returns text[] language sql as $$
  select coalesce(array_agg(from_status || ' > ' || to_status order by occurred_at, id), '{}')
    from jobs.job_events where job_id = pg_temp.id(n) and from_status is not null
$$;
-- The ledger moves of a job: whose, and how much.
create function pg_temp.moves(n text) returns text[] language sql as $$
  select coalesce(array_agg(right(tech_id::text, 2) || ' ' || cents order by created_at, id), '{}')
    from ledger.entries where job_id = pg_temp.id(n)
$$;
create function pg_temp.saved(n text) returns jsonb language sql as $$
  select jsonb_build_object('status', j.status, 'amount', j.amount_cents, 'tech', j.tech_share_cents,
           'business', j.business_share_cents, 'closer', right(j.closed_by::text, 2),
           'closed_now', j.closed_at = now(), 'moves', pg_temp.moves(n),
           'parts', (select count(*) from jobs.job_parts p where p.job_id = j.id))
    from jobs.jobs j where j.id = pg_temp.id(n)
$$;
-- True when a refused close left the job as it was: its status, no money, no closer, no move.
create function pg_temp.untouched(n text, was text) returns boolean language sql as $$
  select j.status = was and j.amount_cents is null and j.closed_at is null
         and j.closed_by is null and pg_temp.moves(n) = '{}'
    from jobs.jobs j where j.id = pg_temp.id(n)
$$;
-- What waits for the customer because of a job.
create function pg_temp.messages(n text) returns jsonb language sql as $$
  select jsonb_build_object(
    'on_the_way', (select count(*) from platform.outbox o where o.name = 'JobMovedOnTheWay'
                    and o.payload ->> 'jobId' = pg_temp.id(n)::text),
    'receipt', (select count(*) from platform.outbox o where o.name = 'JobDone'
                 and o.payload ->> 'jobId' = pg_temp.id(n)::text),
    'review', (select count(*) from messaging.review_requests r where r.job_id = pg_temp.id(n)),
    'review_item', (select count(*) from platform.queue q where q.kind = 'messaging.review_request'
                     and q.payload ->> 'jobId' = pg_temp.id(n)::text))
$$;
-- Who has a notification of this kind about a job.
create function pg_temp.told(n text, kind text) returns text[] language sql as $$
  select coalesce(array_agg(right(user_id::text, 2) order by user_id), '{}')
    from messaging.notifications where job_id = pg_temp.id(n) and category = kind
$$;

-- Answers are kept here first, then read back by the assertion.
create temp table answers (name text primary key, answer jsonb);

-- Close -----------------------------------------------------------------------------------------

select pg_temp.make('10', 'a1', array['accepted']);
select pg_temp.make('11', 'a1', array['accepted', 'on_the_way']);
insert into answers values ('accepted', pg_temp.done('a0', '10')), ('on_the_way', pg_temp.done('a0', '11'));

select is(
  pg_temp.saved('10'),
  '{"status": "done", "amount": 20000, "tech": 9600, "business": 10400, "closer": "a0",
    "closed_now": true, "moves": ["a1 -10400"], "parts": 1}'::jsonb,
  'Given Ann''s accepted job, when Olive closes it as done, then it is done with its money, Olive as closer and the real close time'
);
select is(
  pg_temp.saved('11'),
  '{"status": "done", "amount": 20000, "tech": 9600, "business": 10400, "closer": "a0",
    "closed_now": true, "moves": ["a1 -10400"], "parts": 1}'::jsonb,
  'Given Ann''s on the way job, when Olive closes it as done, then it is done with its money, Olive as closer and the real close time'
);
select is(
  jsonb_build_object('steps', pg_temp.steps('10'), 'last', (
    select jsonb_build_object('by', right(e.user_id::text, 2), 'no_point', e.lat is null and e.lng is null)
      from jobs.job_events e where e.job_id = pg_temp.id('10') and e.to_status = 'done')),
  '{"steps": ["new > accepted", "accepted > done"], "last": {"by": "a0", "no_point": true}}'::jsonb,
  'Given an accepted job closed early, then it has one new event, accepted to done, by Olive with no GPS point, and no on the way or arrived event'
);
select is(
  pg_temp.steps('11'),
  array['new > accepted', 'accepted > on_the_way', 'on_the_way > done'],
  'Given an on the way job closed early, then it has one new event, on the way to done, and no arrived event'
);

select pg_temp.make('12', 'a0', array['accepted']);
insert into answers values ('own', pg_temp.done('a0', '12'));
select is(
  array[pg_temp.status('12')] || pg_temp.moves('12'), array['done', 'a0 -10400'],
  'Given Olive is the job''s tech, when she closes her own accepted job as done, then it is done and the ledger move is hers'
);

select pg_temp.make('13', null, '{}');
select pg_temp.make('14', null, array['offered']);
insert into answers values ('new', pg_temp.done('a0', '13')), ('offered', pg_temp.done('a0', '14'));
select is(
  (select array_agg(pg_temp.word(answer) order by name) from answers where name in ('new', 'offered'))
    || array[pg_temp.untouched('13', 'new')::text, pg_temp.untouched('14', 'offered')::text],
  array['illegal', 'illegal', 'true', 'true'],
  'Given a new or offered job, when Olive closes it as done, then the answer is illegal and nothing is saved'
);

select pg_temp.make('15', 'a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.make('16', 'a1', array['accepted', 'canceled']);
select pg_temp.done('a0', '15');
insert into answers values ('done', pg_temp.done('a0', '15')), ('canceled', pg_temp.done('a0', '16'));
select is(
  (select array_agg(pg_temp.word(answer) order by name) from answers where name in ('done', 'canceled'))
    || pg_temp.moves('15') || array[pg_temp.untouched('16', 'canceled')::text],
  array['illegal', 'illegal', 'a1 -10400', 'true'],
  'Given a done or canceled job, when Olive closes it as done, then the answer is illegal and no second move is written'
);

-- Preview ---------------------------------------------------------------------------------------

select pg_temp.make('20', 'a1', array['accepted']);
select pg_temp.make('21', 'a1', array['accepted', 'on_the_way']);
create function pg_temp.traces() returns jsonb language sql as $$
  select jsonb_build_object(
    'entries', (select count(*) from ledger.entries), 'audit', (select count(*) from audit.log),
    'events', (select count(*) from jobs.job_events), 'outbox', (select count(*) from platform.outbox),
    'jobs', (select jsonb_agg(to_jsonb(j) order by j.id) from jobs.jobs j
              where j.id in (pg_temp.id('20'), pg_temp.id('21'))))
$$;
create temp table before_preview as select pg_temp.traces() as traces;
insert into answers values ('preview accepted', pg_temp.preview('a0', '20')),
                           ('preview on the way', pg_temp.preview('a0', '21'));
select is(
  (select jsonb_agg(answer order by name) from answers where name in ('preview accepted', 'preview on the way'))
    || jsonb_build_object('wrote_nothing', pg_temp.traces() = (select traces from before_preview)),
  (select jsonb_build_array(ann, ann, '{"wrote_nothing": true}'::jsonb)
     from jsonb_build_object('outcome', 'ready', 'tech_id', pg_temp.id('a1'), 'tech_percent', 35,
                             'business_percent', 40, 'tech_owns', false, 'job_percent', null, 'job_type_percent', null,
                             'tax_basis_points', null, 'tech_shares_tax', false) ann),
  'Given Ann''s accepted or on the way job, when Olive asks for the preview, then it answers Ann''s percents and writes nothing'
);

select pg_temp.make('22', 'a0', array['accepted']);
select is(
  (select array[p ->> 'outcome', right(p ->> 'tech_id', 2)] from pg_temp.preview('a0', '22') p),
  array['ready', 'a0'],
  'Given Olive''s own accepted job, when she asks for the preview, then it answers ready'
);
select is(
  (select array_agg(pg_temp.word(pg_temp.preview('a0', n)) order by n)
     from unnest(array['13', '14', '15', '16']) n),
  array['illegal', 'illegal', 'illegal', 'illegal'],
  'Given a new, offered, done or canceled job, when Olive asks for the preview, then the answer is illegal'
);

-- Messages --------------------------------------------------------------------------------------

select pg_temp.make('30', 'a1', array['accepted']);
select pg_temp.make('31', 'a1', array['accepted', 'on_the_way']);
insert into answers values ('quiet accepted', pg_temp.done('a0', '30')),
                           ('quiet on the way', pg_temp.done('a0', '31'));
-- 31 keeps the one row its real move to on the way wrote.
select is(
  jsonb_build_object('30', pg_temp.messages('30') || jsonb_build_object('status', pg_temp.status('30')),
                     '31', pg_temp.messages('31') || jsonb_build_object('status', pg_temp.status('31'))),
  '{"30": {"on_the_way": 0, "receipt": 0, "review": 0, "review_item": 0, "status": "done"},
    "31": {"on_the_way": 1, "receipt": 0, "review": 0, "review_item": 0, "status": "done"}}'::jsonb,
  'Given a customer with an email, when an accepted or on the way job is closed early, then no `JobMovedOnTheWay`, `JobDone` or review request is written'
);

select pg_temp.make('32', 'a1', array['accepted', 'on_the_way']);
create function pg_temp.on_the_way_email(n text) returns jsonb language sql as $$
  select pg_temp.run(null, format('select messaging.on_the_way_email(%L, %L, %L)', pg_temp.id('0a'),
    pg_temp.id(n), (select e.id from jobs.job_events e
                     where e.job_id = pg_temp.id(n) and e.to_status = 'on_the_way')))
$$;
insert into answers values ('email before', pg_temp.on_the_way_email('32'));
select pg_temp.done('a0', '32');
insert into answers values ('email after', pg_temp.on_the_way_email('32'));
select is(
  (select jsonb_object_agg(name, array[answer ->> 'outcome', answer ->> 'reason'])
     from answers where name in ('email before', 'email after')),
  '{"email before": ["send", null], "email after": ["skipped", "not_on_the_way"]}'::jsonb,
  'Given an on the way email not sent yet, when the job is closed early, then it is skipped as `not_on_the_way`'
);

select pg_temp.make('33', 'a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.done('a0', '33');
select is(
  pg_temp.messages('33'), '{"on_the_way": 1, "receipt": 0, "review": 1, "review_item": 1}'::jsonb,
  'Given Olive closes an arrived job, then the review request is queued as before, and no receipt (B717)'
);

select is(
  pg_temp.told('30', 'job_closed'), array['a3'],
  'Given another person with `job.view_all`, when Olive closes early, then they get one `job_closed` and Olive none'
);

select pg_temp.make('34', 'a1', array['accepted', 'on_the_way']);
update jobs.jobs set status_changed_at = now() - interval '61 minutes' where id = pg_temp.id('34');
create temp table alert_waits as
  select count(*) as items from platform.queue q
   where q.kind = 'messaging.stuck_job_alert' and q.state = 'waiting'
     and q.payload ->> 'jobId' = pg_temp.id('34')::text;
select pg_temp.done('a0', '34');
insert into answers values ('stuck', pg_temp.run(null, format('select messaging.alert_stuck_job(%L, %L)',
                                                              pg_temp.id('0a'), pg_temp.id('34'))));
select is(
  jsonb_build_object('waited', (select items from alert_waits),
                     'answer', (select answer from answers where name = 'stuck'),
                     'told', pg_temp.told('34', 'job_stuck')),
  '{"waited": 1, "answer": {"outcome": "skipped", "reason": "not_stuck"}, "told": []}'::jsonb,
  'Given an on the way job with a stuck alert waiting, when it is closed early, then the alert is skipped and nobody is told'
);

-- Numbers ---------------------------------------------------------------------------------------

-- Bob Locks has only these two jobs, with the same money.
select pg_temp.make('b1', 'b0', array['accepted', 'on_the_way', 'arrived'], '0b');
select pg_temp.make('b2', 'b0', array['accepted'], '0b');
select pg_temp.done('b0', 'b1', '0b');
select pg_temp.done('b0', 'b2', '0b');
insert into answers values
  ('month', pg_temp.run('b0', format('select analytics.month_numbers(%L, null)', pg_temp.id('0b')))),
  ('insights', pg_temp.run('b0', format('select analytics.owner_insights(%L, null, null)', pg_temp.id('0b'))));
select is(
  jsonb_build_object(
    'month', (select jsonb_build_array(answer -> 'current' -> 'jobs_done', answer -> 'current' -> 'revenue_cents')
                from answers where name = 'month'),
    'insights', (select jsonb_build_array(answer -> 'techs' -> 0 -> 'jobs_done',
                                          answer -> 'techs' -> 0 -> 'charged_cents')
                   from answers where name = 'insights'),
    -- The two rows are the same but for their job id.
    'kinds_of_row', (select count(distinct f - 'job_id')
                       from answers, jsonb_array_elements(answer -> 'first_jobs') f where name = 'insights'),
    'rows', (select jsonb_array_length(answer -> 'first_jobs') from answers where name = 'insights')),
  '{"month": [2, 40000], "insights": [2, 40000], "kinds_of_row": 1, "rows": 2}'::jsonb,
  'Given one job closed from arrived and one closed early in the same month, then the month''s jobs and money and the owner''s Insights count both alike'
);

insert into answers values
  ('detail', pg_temp.run('a0', format('select jobs.job_detail(%L, %L)', pg_temp.id('0a'), pg_temp.id('10'))));
select is(
  (select jsonb_agg(t -> 'to_status' order by i)
     from answers, jsonb_array_elements(answer -> 'job' -> 'timeline') with ordinality x(t, i)
    where name = 'detail'),
  '["new", "accepted", "done"]'::jsonb,
  'Given a job closed early, when its detail is read, then the timeline has only the steps that happened'
);

-- 40 is 2 hours past its start, 41 is 61 minutes on the way.
select pg_temp.make('40', 'a1', array['accepted'], '0a', now() - interval '2 hours');
select pg_temp.make('41', 'a1', array['accepted', 'on_the_way']);
update jobs.jobs set status_changed_at = now() - interval '61 minutes' where id = pg_temp.id('41');
-- Which of the two Today shows as needing the owner, and which are late or stuck.
create function pg_temp.trouble() returns jsonb language sql as $$
  with today as (
    select pg_temp.run('a0', format('select jobs.board(%L)', pg_temp.id('0a'))) as board
  )
  select jsonb_build_object(
    'needs_you', (select coalesce(jsonb_agg(n -> 'reason'), '[]')
                    from today, jsonb_array_elements(board -> 'needs_you') n
                   where n -> 'job' ->> 'id' in (pg_temp.id('40')::text, pg_temp.id('41')::text)),
    'late', (select count(*) from jobs.jobs j
              where j.id in (pg_temp.id('40'), pg_temp.id('41'))
                and jobs.late_since(j.status, jobs.job_start(j.scheduled_at, j.created_at),
                                    j.status_changed_at, now()) is not null),
    'stuck', jobs.stuck_since(pg_temp.id('0a'), pg_temp.id('41')) is not null)
$$;
insert into answers values ('trouble before', pg_temp.trouble());
select pg_temp.done('a0', '40');
select pg_temp.done('a0', '41');
insert into answers values ('trouble after', pg_temp.trouble());
select is(
  (select jsonb_agg(answer order by name desc) from answers where name like 'trouble%'),
  '[{"needs_you": ["late", "late"], "late": 2, "stuck": true},
    {"needs_you": [], "late": 0, "stuck": false}]'::jsonb,
  'Given a job closed early, then it is no longer late, stuck or in Needs you'
);

-- The database door -----------------------------------------------------------------------------

-- Sets a job to done straight on the table as `who`; `flag` is the job it names in
-- jobs.closing_early (null: not touched). Answers ok or the SQLSTATE.
create function pg_temp.jump(who text, n text, flag text default null) returns text
language plpgsql as $$
declare
  answer text := 'ok';
begin
  if who <> 'owner' then
    execute format('set local role %I', who);
  end if;
  begin
    if flag is not null then
      perform set_config('jobs.closing_early', pg_temp.id(flag)::text, true);
    end if;
    update jobs.jobs set status = 'done' where id = pg_temp.id(n);
  exception when others then
    answer := sqlstate;
  end;
  reset role;
  return answer;
end
$$;

select pg_temp.make('50', 'a1', array['accepted']);
select pg_temp.make('51', 'a1', array['accepted', 'on_the_way']);
select is(
  array[pg_temp.jump('owner', '50'), pg_temp.jump('owner', '51'),
        pg_temp.jump('service_role', '50'), pg_temp.jump('service_role', '51')],
  array['23514', '23514', '23514', '23514'],
  'Given an accepted or on the way job, when its status is set to done outside `jobs.close_job`, then the database rejects it with 23514'
);

create temp table service_jump as select pg_temp.jump('service_role', '50', '50') as answer;
select is(
  array[(select answer <> 'ok' from service_jump)::text, pg_temp.status('50')], array['true', 'accepted'],
  'Given `service_role` sets `jobs.closing_early` itself, when it sets an accepted job to done, then the database rejects it'
);

select pg_temp.make('52', 'a1', array['accepted']);
insert into answers values ('before the next', pg_temp.done('a0', '52'));
select is(
  array[(select pg_temp.word(answer) from answers where name = 'before the next'),
        pg_temp.jump('owner', '50'), pg_temp.status('50')],
  array['closed', '23514', 'accepted'],
  'Given a job closed early, when another accepted job is set to done in the same transaction, then the database rejects it with 23514'
);

-- The two rules, and every other function that reads or guards the flag, so a new one can't slip by.
select is(
  jsonb_build_object(
    'rules_exist', to_regprocedure('jobs.can_close_done(text, boolean)') is not null
      and to_regprocedure('jobs.close_tells_customer(text)') is not null,
    'may_run', (select coalesce(jsonb_agg(p.proname || ' ' || r order by p.proname, r), '[]')
                  from pg_proc p
                 cross join unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
                 where p.pronamespace = 'jobs'::regnamespace and p.proname <> 'close_job'
                   and (p.proname in ('can_close_done', 'close_tells_customer', 'close_asks_review') or p.prosrc like '%jobs.closing_early%')
                   and has_function_privilege(r, p.oid, 'EXECUTE'))),
  '{"rules_exist": true, "may_run": []}'::jsonb,
  'Given the new functions, then no app role may run them'
);

-- Permissions -----------------------------------------------------------------------------------

select pg_temp.make('60', 'a1', array['accepted']);
select pg_temp.make('61', 'a1', array['accepted', 'on_the_way']);
create temp table ann_early as
  with previews as materialized (
    select pg_temp.word(pg_temp.preview('a1', '60')) as one, pg_temp.word(pg_temp.preview('a1', '61')) as two)
  select array[pg_temp.word(pg_temp.done('a1', '60')), pg_temp.word(pg_temp.done('a1', '61')), one, two] as words
    from previews;
select is(
  (select words from ann_early) || array[pg_temp.status('60'), pg_temp.status('61')]
    || pg_temp.moves('60') || pg_temp.moves('61'),
  array['closed', 'closed', 'ready', 'ready', 'done', 'done', 'a1 -10400', 'a1 -10400'],
  'Given Ann''s own accepted or on the way job, when Ann asks for its preview and closes it as done, then it closes with one move (B803)'
);
select is(
  array[(select string_agg(e.from_status || '>' || e.to_status, ',' order by e.seq) from jobs.job_events e
          where e.job_id = pg_temp.id('60') and e.to_status = 'done'),
        pg_temp.messages('60') ->> 'review', pg_temp.messages('61') ->> 'review'],
  array['accepted>done', '1', '1'],
  'And no step is made up, and the customer is asked for a review: the tech who did the job closed it (B803)'
);

select pg_temp.make('62', 'a1', array['accepted', 'on_the_way', 'arrived']);
insert into answers values ('ann arrived', pg_temp.done('a1', '62'));
select is(
  array[(select pg_temp.word(answer) from answers where name = 'ann arrived'), pg_temp.status('62')]
    || pg_temp.moves('62'),
  array['closed', 'done', 'a1 -10400'],
  'Given Ann''s own arrived job, when Ann closes it as done, then it closes as before'
);

select pg_temp.make('63', 'a2', array['accepted']);
select is(
  array[pg_temp.word(pg_temp.done('a1', '63')), pg_temp.word(pg_temp.preview('a1', '63'))],
  array['not_found', 'not_found'],
  'Given another tech''s accepted job, when Ann closes it or asks for its preview, then the answer is not found'
);
select is(
  array[pg_temp.word(pg_temp.done('a3', '63')), pg_temp.word(pg_temp.preview('a3', '63'))],
  array['42501', '42501'],
  'Given a caller with `job.view_all` but no `job.close`, when they close an accepted job or ask for its preview, then it is refused'
);
create temp table bob_tries as
  select array[pg_temp.word(pg_temp.done('b0', '63', '0b')),
               pg_temp.word(pg_temp.preview('b0', '63', '0b'))] as words;
select is(
  (select words from bob_tries) || array[pg_temp.untouched('63', 'accepted')::text],
  array['not_found', 'not_found', 'true'],
  'Given an accepted job of business A, when the owner of business B closes it or asks for its preview, then the answer is not found and nothing is saved'
);

select * from finish();
rollback;
