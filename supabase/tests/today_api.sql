-- B375 acceptance: what needs the owner, each tech now, and the day. Read at a fixed moment.
-- Spec: agent-os/specs/2026-12-22-1807-today-api
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000375' || lpad(short, 3, '0'))::uuid $$;

-- Seed without triggers: a job left arrived for two days can't be walked there.
set local session_replication_role = replica;

-- Olive owns Key Pro (0a) and Calm Keys (0c), Bob owns Bob Locks (0b). Techs of Key Pro: Ann, Ben,
-- Cal (no phone), Eve, Fay (unavailable). Hal the helper only sees every job.
insert into identity.users (id, phone, name)
  select pg_temp.u(v.id), v.phone, v.name
    from (values ('0a0', '+15553750010', 'Olive'), ('0a1', '+15553750011', 'Ann'),
                 ('0a2', '+15553750012', 'Ben'), ('0a3', null, 'Cal'), ('0a5', '+15553750015', 'Eve'),
                 ('0a6', '+15553750016', 'Fay'), ('0a8', '+15553750018', 'Hal'),
                 ('0b0', '+15553750020', 'Bob'), ('0b1', '+15553750021', 'Bea')) v(id, phone, name);
-- Settle-up day: Friday, the default.
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.u('00b'), 'Bob Locks', 'America/New_York'),
  (pg_temp.u('00c'), 'Calm Keys', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1a8'), pg_temp.u('00a'), 'helper', 'Helper'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner'),
  (pg_temp.u('1b1'), pg_temp.u('00b'), 'technician', 'Technician'),
  (pg_temp.u('1c0'), pg_temp.u('00c'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p
   where r.id in (pg_temp.u('1a0'), pg_temp.u('1b0'), pg_temp.u('1c0')) and p.key <> 'job.accept'
  union all
  select r.business_id, r.id, k from identity.roles r, unnest(array['job.accept', 'job.update_status']) k
   where r.id in (pg_temp.u('1a1'), pg_temp.u('1b1'))
  union all
  select pg_temp.u('00a'), pg_temp.u('1a8'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u(v.b), pg_temp.u(v.p), pg_temp.u(v.r)
    from (values ('00a', '0a0', '1a0'), ('00a', '0a1', '1a1'), ('00a', '0a2', '1a1'),
                 ('00a', '0a3', '1a1'), ('00a', '0a5', '1a1'), ('00a', '0a6', '1a1'),
                 ('00a', '0a8', '1a8'), ('00b', '0b0', '1b0'), ('00b', '0b1', '1b1'),
                 ('00c', '0a0', '1c0')) v(b, p, r);
insert into dispatch.availability (business_id, tech_id, available) values
  (pg_temp.u('00a'), pg_temp.u('0a6'), false), (pg_temp.u('00a'), pg_temp.u('0a1'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.u('2b0'), pg_temp.u('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110375', 'Kevin Brooks', 1),
  (pg_temp.u('3b0'), pg_temp.u('00b'), '+15551110375', 'Other Kevin', 1);

-- Read on Friday 2026-12-18 at noon in New York (17:00 UTC). Key Pro's jobs, New York times:
-- c1 Ann, 11:46, accepted (14 minutes). c7 Eve, 11:45, accepted (15 minutes). c2 Ben on the way
-- since 11:30. c3 no tech, tomorrow. c4 Cal arrived yesterday, c6 Ann arrived on Wednesday, both
-- never closed. c5 Cal, 15:00. c8 Ben, done today. c9 canceled, d0 deleted, d1 Ann done yesterday
-- at 23:30, which is today in UTC.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       number, duration_minutes, scheduled_at, status, status_changed_at, tech_id,
                       quoted_price_cents, amount_cents, payment_method, paid_to, tech_percent,
                       tech_share_cents, business_share_cents, closed_at, deleted_at)
  select pg_temp.u(v.id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St',
         pg_temp.u('0a0'), '2026-12-14 15:00Z', 1000 + v.n, 60, v.start, v.status, v.changed,
         pg_temp.u(v.tech), v.quoted, v.amount,
         case v.status when 'done' then 'cash' end, case v.status when 'done' then 'business' end,
         case v.status when 'done' then 0 end, case v.status when 'done' then 0 end, v.amount,
         case when v.status in ('done', 'canceled') then v.changed end, v.gone
    from (values
      ('0c1', 1, '2026-12-18 16:46Z'::timestamptz, 'accepted', '2026-12-18 13:00Z'::timestamptz, '0a1', 10000, null::int, null::timestamptz),
      ('0c2', 2, '2026-12-18 16:45Z', 'on_the_way', '2026-12-18 16:30Z', '0a2', 20000, null, null),
      ('0c3', 3, '2026-12-19 15:00Z', 'new', '2026-12-14 15:00Z', null, 7000, null, null),
      ('0c4', 4, '2026-12-17 20:00Z', 'arrived', '2026-12-17 20:05Z', '0a3', 7000, null, null),
      ('0c5', 5, '2026-12-18 20:00Z', 'accepted', '2026-12-18 13:00Z', '0a3', null, null, null),
      ('0c6', 6, '2026-12-16 20:00Z', 'arrived', '2026-12-16 20:05Z', '0a1', 7000, null, null),
      ('0c7', 7, '2026-12-18 16:45Z', 'accepted', '2026-12-18 13:00Z', '0a5', 5000, null, null),
      ('0c8', 8, '2026-12-18 14:00Z', 'done', '2026-12-18 15:00Z', '0a2', 9000, 15000, null),
      ('0c9', 9, '2026-12-18 19:00Z', 'canceled', '2026-12-18 15:00Z', '0a2', 9000, null, null),
      ('0d0', 10, '2026-12-18 19:00Z', 'new', '2026-12-18 15:00Z', null, 9000, null, '2026-12-18 16:00Z'),
      ('0d1', 11, '2026-12-18 04:30Z', 'done', '2026-12-18 04:50Z', '0a1', 9000, 9900, null)
    ) v(id, n, start, status, changed, tech, quoted, amount, gone);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       number, duration_minutes, scheduled_at, status, status_changed_at, tech_id) values
  (pg_temp.u('0e1'), pg_temp.u('00b'), pg_temp.u('3b0'), pg_temp.u('2b0'), '9 Elm St', pg_temp.u('0b0'), '2026-12-14 15:00Z', 1001, 60, '2026-12-18 15:00Z', 'accepted', '2026-12-18 13:00Z', pg_temp.u('0b1'));

-- Ann is owed 63.00, Ben owes 310.00 from two jobs since the last settle-up, Eve is even.
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents) values
  (pg_temp.u('4a1'), pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('0d1'), 'job', 6300),
  (pg_temp.u('4a2'), pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('0c8'), 'job', -30000),
  (pg_temp.u('4a3'), pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('0c9'), 'job', -1000),
  (pg_temp.u('4a4'), pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('0c2'), 'job', -5000),
  (pg_temp.u('4a5'), pg_temp.u('00a'), pg_temp.u('0a5'), pg_temp.u('0c1'), 'job', 500),
  (pg_temp.u('4a6'), pg_temp.u('00a'), pg_temp.u('0a5'), pg_temp.u('0c7'), 'job', -500),
  (pg_temp.u('4b1'), pg_temp.u('00b'), pg_temp.u('0b1'), pg_temp.u('0e1'), 'job', -7700);
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_by, closed_at) values
  (pg_temp.u('5a1'), pg_temp.u('00a'), pg_temp.u('0a2'), -5000, 1, pg_temp.u('0a0'), '2026-12-11 22:00Z');
insert into ledger.settlement_entries (business_id, settlement_id, entry_id) values
  (pg_temp.u('00a'), pg_temp.u('5a1'), pg_temp.u('4a4'));
-- Ben still asks about c8. Ann's ask about d1 has its answer.
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, created_at, answered_at, answered_entry_id) values
  (pg_temp.u('00a'), pg_temp.u('0c8'), pg_temp.u('0a2'), 'wrong_price', '2026-12-18 15:30Z', null, null),
  (pg_temp.u('00a'), pg_temp.u('0d1'), pg_temp.u('0a1'), 'wrong_price', '2026-12-18 05:30Z', now(), pg_temp.u('4a1')),
  (pg_temp.u('00b'), pg_temp.u('0e1'), pg_temp.u('0b1'), 'wrong_price', '2026-12-18 15:30Z', null, null);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true)
$$;
-- Today at a moment, as the owner of the database but with a person's claims. Until the function
-- exists each test fails on its own, not the whole file.
create function pg_temp.today(person text, business text, at timestamptz) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.sign_in(person);
  execute 'select jobs.today_at($1, $2)' into answer using pg_temp.u(business), at;
  return answer;
exception when undefined_function then
  return '{"needs_you": [{"reason": "jobs.today_at is missing"}]}'::jsonb;
end
$$;
-- "late c7": each reason with the job, or the tech of a balance, in the answer's order.
create function pg_temp.reasons(answer jsonb) returns text language sql as $$
  select coalesce(string_agg((x ->> 'reason') || ' '
           || right(coalesce(x #>> '{job,id}', x ->> 'tech_id'), 2), ', ' order by o), '')
    from jsonb_array_elements(answer -> 'needs_you') with ordinality l(x, o)
$$;
create function pg_temp.row_of(answer jsonb, reason text, short text) returns jsonb language sql as $$
  select x from jsonb_array_elements(answer -> 'needs_you') x
   where x ->> 'reason' = row_of.reason
     and right(coalesce(x #>> '{job,id}', x ->> 'tech_id'), 2) = row_of.short
$$;
create function pg_temp.tech(answer jsonb, name text) returns jsonb language sql as $$
  select x from jsonb_array_elements(answer -> 'techs') x where x ->> 'name' = tech.name
$$;

create temp table noon as select pg_temp.today('0a0', '00a', '2026-12-18 17:00Z') as t;

select is((select pg_temp.reasons(t) from noon),
  'late c7, no_tech c3, not_closed c6, question c8, balance a1, balance a2',
  'Given a job with no tech, a late tech, a job not closed from an earlier day, a question on a line and a balance on settle-up day, then each is listed once with its reason, in that order: late, no tech, not closed, question, balance');
select is((select (t ->> 'needs_you_count')::integer from noon), 6, 'the count is the rows');
select ok((select pg_temp.row_of(t, 'late', 'c1') is null from noon)
  and pg_temp.row_of(pg_temp.today('0a0', '00a', '2026-12-18 17:01Z'), 'late', 'c1') is not null,
  'Given an accepted job 14 minutes past its start, then it is not late; at 15 minutes it is');
select is((select pg_temp.row_of(t, 'not_closed', 'c6') - 'job' from noon),
  '{"reason": "not_closed", "jobs": 2, "since_day": "2026-12-16", "tech_name": null}'::jsonb,
  'Given two jobs not closed from earlier days, then they are one row with their count, the oldest day and job');
select is(pg_temp.row_of(pg_temp.today('0a0', '00a', '2026-12-17 17:00Z'), 'not_closed', 'c6') ->> 'tech_name', 'Ann',
  'jobs not closed name the tech when they are all one tech''s');
select ok((select t -> 'needs_you' = '[]' and t -> 'needs_you_count' = '0'
             from (select pg_temp.today('0a0', '00c', '2026-12-18 17:00Z') as t) c),
  'Given no such job, question or balance, then the list is empty and the count is 0');
select is((select pg_temp.row_of(t, 'late', 'c7') - 'job' from noon),
  jsonb_build_object('reason', 'late', 'late_since', '2026-12-18 16:45Z'::timestamptz, 'tech_phone', '+15553750015'),
  'Given a late job, then its row has the tech''s phone and since when');
select is(pg_temp.row_of(pg_temp.today('0a0', '00a', '2026-12-18 20:15Z'), 'late', 'c5') -> 'tech_phone', 'null'::jsonb,
  'a late tech with no saved phone has a null phone');
select is(pg_temp.reasons(pg_temp.today('0a0', '00a', '2026-12-17 17:00Z')),
  'no_tech c3, not_closed c6, question c8',
  'Given a balance and a day that is not the settle-up day, then no balance is listed');
select ok((select pg_temp.row_of(t, 'balance', 'a5') is null
              and pg_temp.row_of(t, 'balance', 'a1') is not null from noon), 'techs who are even are never listed');
select is((select pg_temp.row_of(t, 'balance', 'a2') from noon),
  jsonb_build_object('reason', 'balance', 'tech_id', pg_temp.u('0a2'), 'tech_name', 'Ben',
    'balance_cents', -31000, 'jobs', 2, 'settled_at', '2026-12-11 22:00Z'::timestamptz),
  'Given a balance row, then it has the jobs since the last settle-up and when that was');
select ok((select pg_temp.row_of(t, 'question', 'd1') is null
              and pg_temp.row_of(t, 'question', 'c8') ->> 'tech_name' = 'Ben' from noon),
  'Given an answered question, then it is not listed; an open one names who asked');

-- The techs.
select is((select pg_temp.tech(t, 'Ben') #>> '{now,job,id}' from noon), pg_temp.u('0c2')::text,
  'Given a tech on the way or arrived today, then the answer has that job now');
select is((select pg_temp.tech(t, 'Eve') #>> '{now,job,id}' from noon), pg_temp.u('0c7')::text,
  'Given a tech with an accepted job whose start has passed, then that job is now');
select ok((select pg_temp.tech(t, 'Cal') -> 'now' = 'null'
              and (pg_temp.tech(t, 'Cal') ->> 'free_until')::timestamptz = '2026-12-18 20:00Z' from noon),
  'Given a tech with only a later accepted job today, then they are free until its start, a job left open from an earlier day or not');
select ok((select pg_temp.tech(t, 'Fay') -> 'now' = 'null' and pg_temp.tech(t, 'Fay') -> 'free_until' = 'null'
             from noon),
  'Given a tech with nothing left today, then they are free with no end');
select is((select string_agg((x ->> 'name') || ' ' || (x ->> 'available'), ', ' order by o)
             from noon, jsonb_array_elements(t -> 'techs') with ordinality l(x, o)),
  'Ann true, Ben true, Cal true, Eve true, Fay false',
  'Given a tech marked unavailable, then `available` is false; the techs come by name');

-- The day.
select is((select t -> 'totals' from noon),
  '{"jobs": 5, "done": 1, "in_progress": 1, "booked_cents": 50000, "techs_owe_cents": 31000}'::jsonb,
  'Given jobs that start today, then totals count them, the done and the in progress ones, and add what is booked; canceled, deleted and other days'' jobs are left out. Techs owe adds only what techs owe');
select is((select t ->> 'settle_up_on' from noon), '2026-12-18', 'on the settle-up weekday its next date is today');
select is(pg_temp.today('0a0', '00a', '2026-12-19 17:00Z') ->> 'settle_up_on', '2026-12-25',
  'the day after, the next settle-up date is a week on');

-- Who sees what. Hal holds job.view_all only.
create temp table hal as select pg_temp.today('0a8', '00a', '2026-12-18 17:00Z') as t;
select ok((select pg_temp.row_of(t, 'late', 'c7') -> 'tech_phone' = 'null'
              and (select bool_and(x -> 'phone' = 'null') from jsonb_array_elements(t -> 'techs') x) from hal)
  and (select pg_temp.tech(t, 'Ann') ->> 'phone' = '+15553750011' from noon),
  'Given no `team.manage`, then every phone is null');
select ok((select pg_temp.reasons(t) = 'late c7, no_tech c3, not_closed c6'
              and t #> '{totals,techs_owe_cents}' = 'null' from hal),
  'Given no `balance.view_all`, then no question or balance is listed and techs_owe_cents is null');
select ok((select pg_temp.reasons(t) = 'late e1, question e1, balance b1'
              and jsonb_array_length(t -> 'techs') = 1 and t #> '{totals,techs_owe_cents}' = '7700'
             from (select pg_temp.today('0b0', '00b', '2026-12-18 17:00Z') as t) b),
  'Given another business''s jobs, techs, questions and balances, then none show');
select is((select count(*)::integer from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             cross join unnest(array['jovi_api', 'anon', 'authenticated', 'service_role']) app(role)
            where (n.nspname, p.proname) in (('jobs', 'today_at'), ('ledger', 'open_balances'),
                    ('ledger', 'open_questions'), ('identity', 'settle_up_weekday'),
                    ('dispatch', 'is_available'))
              and not has_function_privilege(app.role, p.oid, 'execute')), 20,
  'Given the new functions, when the API role or any app role calls them itself, then it is refused');

-- One right at a time: Hal gets just these on top of job.view_all.
create function pg_temp.hal_with(actions text[]) returns jsonb language plpgsql as $$
begin
  set local session_replication_role = replica;
  delete from identity.role_permissions
   where role_id = pg_temp.u('1a8') and permission_key <> 'job.view_all';
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select pg_temp.u('00a'), pg_temp.u('1a8'), a from unnest(actions) a;
  set local session_replication_role = origin;
  return pg_temp.today('0a8', '00a', '2026-12-18 17:00Z');
end
$$;
select ok((select pg_temp.reasons(t) = 'late c7, no_tech c3, not_closed c6'
              and t #> '{totals,techs_owe_cents}' = 'null' and jsonb_array_length(t -> 'techs') = 5
             from (select pg_temp.hal_with('{balance.view_all}') as t) h),
  'Given `balance.view_all` without `balance.view_own`, then the rest of the board still shows, with no question or balance');
select ok((select pg_temp.reasons(t) = 'late c7, no_tech c3, not_closed c6, question c8, balance a1, balance a2'
              and t #> '{totals,techs_owe_cents}' = '31000' and pg_temp.tech(t, 'Ann') -> 'phone' = 'null'
              and pg_temp.row_of(t, 'late', 'c7') -> 'tech_phone' = 'null'
             from (select pg_temp.hal_with('{balance.view_all,balance.view_own}') as t) h),
  'Given the balance rights and no `team.manage`, then questions and balances show and phones do not');
select ok((select pg_temp.reasons(t) = 'late c7, no_tech c3, not_closed c6'
              and t #> '{totals,techs_owe_cents}' = 'null' and pg_temp.tech(t, 'Ann') ->> 'phone' = '+15553750011'
              and pg_temp.row_of(t, 'late', 'c7') ->> 'tech_phone' = '+15553750015'
             from (select pg_temp.hal_with('{team.manage}') as t) h),
  'Given `team.manage` and no balance rights, then phones show and questions and balances do not');

set local session_replication_role = replica;
update jobs.jobs set status = 'arrived', status_changed_at = '2026-12-18 16:00Z' where id = pg_temp.u('0e1');
-- Ben is erased with his balance, his open question and a job he was on the way to.
update identity.memberships set deleted_at = now() where user_id = pg_temp.u('0a2');
insert into identity.erased_members (business_id, user_id, erased_at)
  values (pg_temp.u('00a'), pg_temp.u('0a2'), now());
set local session_replication_role = origin;
select ok((select pg_temp.tech(t, 'Bea') #>> '{now,job,id}' = pg_temp.u('0e1')::text
              and t #>> '{totals,in_progress}' = '1'
             from (select pg_temp.today('0b0', '00b', '2026-12-18 17:00Z') as t) b),
  'Given a tech who arrived today, then that job is now and counts as in progress');
select ok((select pg_temp.row_of(t, 'balance', 'a2') -> 'tech_name' = 'null'
              and pg_temp.row_of(t, 'balance', 'a2') ->> 'balance_cents' = '-31000'
              and pg_temp.row_of(t, 'question', 'c8') -> 'tech_name' = 'null'
              and pg_temp.row_of(t, 'late', 'c2') -> 'tech_phone' = 'null'
              and t::text !~ 'Ben|5553750012'
             from (select pg_temp.today('0a0', '00a', '2026-12-18 17:40Z') as t) c),
  'Given an erased tech with a balance and an open question, then both rows show with no name, and no phone');
-- Signed in as Olive: ledger.balances checks the caller.
select is((select jsonb_agg(jsonb_build_object('tech_id', b.tech_id, 'tech_name', b.tech_name,
                                               'balance_cents', b.balance_cents, 'jobs', b.jobs,
                                               'settled_at', b.settled_at) order by b.tech_id)
             from ledger.open_balances(pg_temp.u('00a')) b),
  (select jsonb_agg(x order by x ->> 'tech_id') from jsonb_array_elements(ledger.balances(pg_temp.u('00a'))) x
    where x ->> 'balance_cents' <> '0'),
  'Given open and settled entries, then the balances, jobs and last settle-ups are those of `ledger.balances`');

-- Past the cap.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       number, duration_minutes, status, status_changed_at)
  select gen_random_uuid(), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St', pg_temp.u('0a0'),
         '2026-12-18 15:00Z', 2000 + n, 60, 'new', '2026-12-18 15:00Z' from generate_series(1, 60) n;
set local session_replication_role = origin;
select ok((select jsonb_array_length(t -> 'needs_you') = 50 and t -> 'needs_you_count' = '66'
             from (select pg_temp.today('0a0', '00a', '2026-12-18 17:00Z') as t) c),
  'Given more than 50 rows, then the first 50 are listed and the count says them all');

-- Through the granted door, as the API.
select pg_temp.sign_in('0a0');
set local role jovi_api;
select ok((select b ?& array['needs_you', 'needs_you_count', 'techs', 'totals', 'settle_up_on', 'open_now',
                            'today', 'closed', 'revenue_cents'] from jobs.board(pg_temp.u('00a')) b),
  'the board answers the new fields with the old ones');
reset role;
select is((select prosecdef from pg_proc where proname = 'today_at'), false,
  'today_at adds no rights of its own');

select * from finish();
rollback;
