-- B855 acceptance: past jobs of a file are saved, seen, and taken back. Names and numbers are made up.
-- Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000855' || lpad(short, 3, '0'))::uuid $$;

-- Seed without triggers: rows are written straight in their state.
set local session_replication_role = replica;
-- Olive owns Key Pro (0a) with tech Ann; Bob owns Bob Locks (0b). Both joined last month.
insert into auth.users (id) values (pg_temp.u('0a0')), (pg_temp.u('0a1')), (pg_temp.u('0b0'));
insert into identity.users (id, phone, name) values
  (pg_temp.u('0a0'), '+15558550010', 'Olive'), (pg_temp.u('0a1'), '+15558550011', 'Ann'),
  (pg_temp.u('0b0'), '+15558550020', 'Bob');
insert into identity.businesses (id, name, time_zone, created_at) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York', now() - interval '1 month'),
  (pg_temp.u('00b'), 'Bob Locks', 'America/New_York', now() - interval '1 month');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p
   where r.id in (pg_temp.u('1a0'), pg_temp.u('1b0'))
  union all
  select pg_temp.u('00a'), pg_temp.u('1a1'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0')),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1')),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 45),
  (pg_temp.u('2b0'), pg_temp.u('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, created_at, updated_at) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110855', 'Known Kevin', '1 Main St', 0,
   now() - interval '9 days', now() - interval '9 days');
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.as(person text, statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  execute 'select to_jsonb(x.a) from (' || statement || ') x(a)' into answer;
  return answer;
exception when insufficient_privilege then return '{"outcome": "forbidden"}';
end
$$;

-- What the API sends: five jobs in two months of last year.
create temp table file_rows as select $j$[
  {"n":0,"sheet":"Jobs","row":2,"day":"2025-03-14","amount_cents":24000,"quoted_cents":15000,"job_type_id":"00000000-0000-0000-0000-0000008552a0","new_type_name":null,"phone":"+15551110855","customer":"Kev B","address":"88 Elm St","notes":"Payment: Zelle","tech_name":"Dani","tech_share_cents":7000,"parts_cents":4000,"parts_by":"business"},
  {"n":1,"sheet":"Jobs","row":3,"day":"2025-03-20","amount_cents":10000,"quoted_cents":null,"job_type_id":null,"new_type_name":"Mailbox","phone":"+15551110856","customer":"New Nina","address":"7 Cedar Ct","notes":null,"tech_name":"Dani","tech_share_cents":3000,"parts_cents":1000,"parts_by":"tech"},
  {"n":2,"sheet":"Jobs","row":4,"day":"2025-04-02","amount_cents":30000,"quoted_cents":null,"job_type_id":null,"new_type_name":"mailbox","phone":"+15551110856","customer":"New Nina","address":"9 River Ln","notes":null,"tech_name":null,"tech_share_cents":null,"parts_cents":4500,"parts_by":"business"},
  {"n":3,"sheet":"Jobs","row":5,"day":"2025-04-02","amount_cents":5000,"quoted_cents":null,"job_type_id":"00000000-0000-0000-0000-0000008552a0","new_type_name":null,"phone":null,"customer":"No Phone Ned","address":null,"notes":null,"tech_name":null,"tech_share_cents":2000,"parts_cents":0,"parts_by":"business"},
  {"n":4,"sheet":"Jobs","row":6,"day":"2025-03-14","amount_cents":1000,"quoted_cents":null,"job_type_id":"00000000-0000-0000-0000-0000008552a0","new_type_name":null,"phone":null,"customer":null,"address":null,"notes":null,"tech_name":null,"tech_share_cents":0,"parts_cents":null,"parts_by":"business"}
]$j$::jsonb as rows;

create function pg_temp.save(person text, id text, business text default '00a', version int default 0) returns jsonb
language sql as $$
  select pg_temp.as(person, format('select jobs.save_import(%L, %L, %L, %L)', pg_temp.u(id), pg_temp.u(business),
    jsonb_build_object('file_name', 'Old jobs.xlsx', 'left_out_rows', 2, 'version', version), (select rows from file_rows)))
$$;
create function pg_temp.undo(person text, id text, business text default '00a') returns jsonb language sql as $$
  select pg_temp.as(person, format('select jobs.undo_import(%L, %L)', pg_temp.u(business), pg_temp.u(id)))
$$;
create function pg_temp.months() returns jsonb language sql as $$
  select pg_temp.as('0a0', format('select analytics.history_months(%L)', pg_temp.u('00a'))) -> 'months'
$$;
create function pg_temp.month(wanted text) returns jsonb language sql as $$
  select m - 'average_cents' - 'earnings_cents' from jsonb_array_elements(pg_temp.months()) m where m ->> 'month' = wanted
$$;
create function pg_temp.job(n int) returns uuid language sql as $$
  select id from jobs.jobs where business_id = pg_temp.u('00a') and import_row = n
$$;
create temp table before as select
  (select count(*) from jobs.job_events) as events, (select count(*) from platform.outbox) as outbox,
  (select count(*) from platform.queue) as queued, (select count(*) from ledger.entries) as entries,
  (select count(*) from messaging.notifications) as notices, pg_temp.months() as months;

-- Permissions
select is(pg_temp.save('0a1', 'f01') ->> 'outcome', 'forbidden', 'Given a tech, when they import, then no');
select is(pg_temp.save('0b0', 'f01') ->> 'outcome', 'forbidden', 'Given the owner of another business, when they import here, then no');
select is(
  concat_ws(' ', pg_temp.as('0a1', format('select jobs.list_imports(%L)', pg_temp.u('00a'))) ->> 'outcome',
    pg_temp.as('0a1', format('select jobs.import_facts(%L, null, null, null)', pg_temp.u('00a'))) ->> 'outcome',
    pg_temp.undo('0a1', 'f01') ->> 'outcome'),
  'forbidden forbidden forbidden', 'and a tech can''t check, list or undo');

-- Facts
select is(
  pg_temp.as('0a0', format('select jobs.import_facts(%L, %L, %L, %L)', pg_temp.u('00a'),
    '{+15551110855,+15551110856}', '2025-03-01', '2025-04-30')) - 'today',
  jsonb_build_object('version', 0, 'known_phones', jsonb_build_array('+15551110855'), 'saved', '[]'::jsonb,
    'team', jsonb_build_array(jsonb_build_object('id', pg_temp.u('0a1'), 'name', 'Ann'),
                              jsonb_build_object('id', pg_temp.u('0a0'), 'name', 'Olive')),
    'job_types', jsonb_build_array(jsonb_build_object('id', pg_temp.u('2a0'), 'name', 'Rekey'))),
  'Given an owner, when a file is checked, then the API gets the team, job types and known phones');

-- Save
create temp table saved as select pg_temp.save('0a0', 'f01') as answer;
select is(
  (select answer - 'import' || (answer -> 'import') - 'created_at' - 'id' from saved),
  '{"outcome": "saved", "file_name": "Old jobs.xlsx", "jobs": 5, "charged_cents": 70000, "new_customers": 1,
    "left_out_rows": 2, "first_day": "2025-03-14", "last_day": "2025-04-02", "created_by_name": "Olive"}'::jsonb,
  'Given a checked file, when it is imported, then the import says what came in');
select is(
  (select string_agg(concat_ws(' ', j.number, j.import_row, j.status, to_char(j.closed_at at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI'),
            j.amount_cents, coalesce(j.tech_share_cents::text, '-'), coalesce(j.business_share_cents::text, '-'),
            coalesce(j.tech_id::text, 'no tech'), coalesce(j.imported_tech_name, '-')), E'\n' order by j.number)
     from jobs.jobs j where j.business_id = pg_temp.u('00a')),
  E'1001 2 done 2025-03-14 12:00 24000 7000 17000 no tech Dani\n1002 6 done 2025-03-14 12:00 1000 0 1000 no tech -\n'
  '1003 3 done 2025-03-20 12:00 10000 3000 7000 no tech Dani\n1004 4 done 2025-04-02 12:00 30000 - - no tech -\n'
  '1005 5 done 2025-04-02 12:00 5000 2000 3000 no tech -',
  'then each job is done on its own day, with the file''s amounts, and the tech''s name, numbered by date');
select is(
  (select concat_ws(' ', (select count(*) from jobs.job_events) - events, (select count(*) from platform.outbox) - outbox,
     (select count(*) from platform.queue) - queued, (select count(*) from ledger.entries) - entries,
     (select count(*) from messaging.notifications) - notices) from before),
  '0 0 0 0 0', 'then no ledger line, job event, outbox event, queue item or notification is written');
select is(
  (select string_agg(concat_ws('|', phone, name, last_address, job_count), ' ' order by phone)
     from customers.customers where business_id = pg_temp.u('00a') and deleted_at is null),
  '+15551110855|Known Kevin|1 Main St|1 +15551110856|New Nina|9 River Ln|2',
  'Given a known phone, then that customer''s name and address stay as they were; a new phone adds a customer');
select is(
  (select count(*)::int from customers.customers where business_id = pg_temp.u('00a') and deleted_at is not null
      and num_nonnulls(phone, name, last_address) = 0),
  2, 'Given a row with a name and no phone, then no customer shows in Customers');
select is((select string_agg(name, ',' order by name) from jobs.job_types where business_id = pg_temp.u('00a')),
  'Mailbox,Rekey', 'Given a job type written two ways, then it is added once');
select is(pg_temp.save('0a0', 'f01') ->> 'outcome' || (select count(*) from jobs.jobs where business_id = pg_temp.u('00a')),
  'saved5', 'Given the same import id twice, then the jobs are saved once');
select is(pg_temp.save('0a0', 'f02') ->> 'outcome', 'changed', 'Given another import came in since the check, then changed');
select is(pg_temp.save('0b0', 'f01', '00b') ->> 'outcome', 'id_taken', 'Given the id of another business''s import, then id_taken');

-- After it
select is(jsonb_array_length(pg_temp.months()) > 12 and pg_temp.months() -> -1 ->> 'month' = '2025-03', true,
  'Given jobs from last year, then History has every month from the oldest one');
select is(pg_temp.month('2025-03'),
  '{"month": "2025-03", "revenue_cents": 35000, "jobs_done": 3, "imported_jobs": 3, "business_profit_cents": 21000, "settlement": "closed"}'::jsonb,
  'with revenue, jobs and profit: 130 + 10 + 70');
select is(pg_temp.month('2025-04') -> 'business_profit_cents', 'null'::jsonb,
  'Given a month with a job whose kept is unknown, then its profit is null');
create function pg_temp.detail(n int) returns jsonb language sql as $$
  select pg_temp.as('0a0', format('select jobs.job_detail(%L, %L)', pg_temp.u('00a'), pg_temp.job(n))) -> 'job'
$$;
select is(pg_temp.detail(2) -> 'imported' #- '{imported_at}',
  '{"file_name": "Old jobs.xlsx", "sheet": "Jobs", "row": 2, "day": "2025-03-14", "customer_name": null, "address": "88 Elm St",
    "notes": "Payment: Zelle", "amount_cents": 24000, "parts_cents": 4000, "tech_pay_cents": 7000, "kept_cents": 13000}'::jsonb,
  'Given an imported job, then its detail says which file and row it came from, and its money');
select is(
  concat_ws(' ', pg_temp.detail(3) #>> '{imported,kept_cents}', pg_temp.detail(4) #>> '{imported,kept_cents}',
    pg_temp.detail(5) #>> '{imported,customer_name}', pg_temp.detail(5) #>> '{imported,address}', pg_temp.detail(5) ->> 'customer',
    pg_temp.detail(2) #>> '{customer,name}', pg_temp.detail(2) ->> 'tech_name'),
  '7000 No Phone Ned Known Kevin Dani', 'and unknown amounts, no address and no customer stay empty');
create function pg_temp.found(term text) returns text language sql as $$
  select string_agg(concat_ws(' ', r ->> 'customer_name', r ->> 'tech_name', r ->> 'imported'), ', ' order by r ->> 'number')
    from jsonb_array_elements(pg_temp.as('0a0', format('select jobs.jobs_table(business => %L, term => %L, statuses => null,
      tech_ids => null, job_type_ids => null, customer => null, methods => null, min_cents => null, max_cents => null,
      from_at => null, to_at => null, lead_sources => null, weekdays => null, hours => null, done_from => null, done_to => null,
      only_needs_you => null, at => null, after_place => null, after_days_ago => null, after_start => null, after_id => null, page_size => 50)',
      pg_temp.u('00a'), term)) -> 'items') r
$$;
select is(pg_temp.found('ned') || ' / ' || pg_temp.found('dani'), 'No Phone Ned true / Known Kevin Dani true, New Nina Dani true',
  'Given imported jobs, then the job list shows the name and the tech of the file, and the word search finds them');
select is(
  concat_ws(' ',
    pg_temp.as('0a0', format('select jobs.job_money(%L, %L)', pg_temp.u('00a'), pg_temp.job(2))) ->> 'outcome',
    pg_temp.as('0a0', format('select jobs.correct_check(%L, %L)', pg_temp.u('00a'), pg_temp.job(2))) ->> 'outcome',
    pg_temp.as('0a0', format('select jobs.correction_peek(%L, %L)', pg_temp.u('00a'), pg_temp.job(2))) ->> 'outcome',
    coalesce(pg_temp.as('0a0', format('select jobs.invoice_job(%L, %L, true)', pg_temp.u('00a'), pg_temp.job(2)))::text, 'none'),
    coalesce(jobs.receipt_job(pg_temp.u('00a'), pg_temp.job(2))::text, 'none')),
  'illegal illegal illegal none none', 'Given one, when it is corrected, invoiced, estimated or its receipt is sent, then it is refused');
create temp table insight as
  select pg_temp.as('0a0', format('select analytics.owner_insights_on(%L, ''2025-04'', null, current_date)', pg_temp.u('00a'))) as a;
select is(
  (select concat_ws(' ', a ->> 'kept_unknown_jobs', jsonb_array_length(a -> 'busy'), a #>> '{days,0,kept_cents}', a #>> '{days,0,charged_cents}',
                    a ->> 'jobs_ever') from insight),
  '1 0 3000 35000 5', 'Given imported jobs, then insights answers, busy hours leave them out, and unknown kept is counted');
select is(
  (select string_agg(concat_ws(' ', t ->> 'name', t ->> 'kept_unknown_jobs'), ', ' order by t ->> 'name') from insight, jsonb_array_elements(a -> 'job_types') t)
    || ' / ' || (select a ->> 'payments' from insight),
  'Mailbox 1, Rekey 0 / []', 'and each job type says how many it doesn''t know; how they paid is not in the file');
select is(
  (select sum((d ->> 'kept_unknown_jobs')::int)::int from jsonb_array_elements(
     analytics.returning_customers_on(pg_temp.u('00a'), '2025-04', true, current_date) -> 'days') d),
  1, 'and customers who come back counts the unknown ones too');
select is(
  (select coalesce(min(m ->> 'month') >= to_char(now() - interval '2 months', 'YYYY-MM'), true) from jsonb_array_elements(
     pg_temp.as('0a1', format('select analytics.history_months(%L)', pg_temp.u('00a'))) -> 'months') m),
  true, 'Given a tech, then History has no months from before they joined');
select is(
  (select concat_ws(' ', s ->> 'create_job', s ->> 'close_job', s ->> 'job_types_saved')
     from jobs.get_started_signals(pg_temp.u('00a')) s),
  'false false false', 'Given imports only, then Get started still asks for the first job');
select is(analytics.check_monthly_stats() ->> 'drifted_months', '0', 'Given the nightly check of monthly sums, then it finds no difference');
select is(
  pg_temp.as('0a1', format('select coalesce(count(*), 0) from jobs.matching_jobs(%L, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null)', pg_temp.u('00a'))),
  '0'::jsonb, 'Given a tech, then they see no imported job');
select throws_ok(format('update jobs.jobs set tech_id = %L where id = %L', pg_temp.u('0a1'), pg_temp.job(2)), null, null,
  'Given an imported job, when a tech is put on it, then it is refused');

select is(
  (select string_agg(coalesce(jobs.imported_answer(j) ->> 'parts_cents', 'not said'), ' ' order by j.import_row)
     from jobs.jobs j where j.business_id = pg_temp.u('00a')),
  '4000 1000 4500 0 not said', 'Given parts, $0 of parts and no word of parts, then each is kept apart');
do $$ begin perform jobs.forget_imported_tech(pg_temp.u('00a'), 'dani '); end $$;
select is((select count(*)::int from jobs.jobs where imported_tech_name is not null and business_id = pg_temp.u('00a')), 0,
  'Given a member who is erased, then their name goes from imported jobs');

select isnt(pg_temp.as('0a0', format('select jobs.usual_area(%L)', pg_temp.u('00a'))) ->> 'text', 'No address',
  'Given an imported job with no address, then it is not where the business works');

update jobs.jobs set imported_tech_name = 'Ann' where id = pg_temp.job(2);
savepoint erased;
do $$ begin perform identity.erase_login(pg_temp.u('0a1'), now()); end $$;
select is((select imported_tech_name from jobs.jobs where id = pg_temp.job(2)), null,
  'Given a person whose account goes, then their name goes from imported jobs');
rollback to erased;
savepoint erased;
do $$ begin perform identity.erase_member_data(pg_temp.u('00a'), pg_temp.u('0a1'), now()); end $$;
select is((select imported_tech_name from jobs.jobs where id = pg_temp.job(2)), null,
  'and of a member erased in one business');
rollback to erased;

-- Undo: Nina is edited later; a second import holds one more job of Kevin's.
update file_rows set rows = jsonb_build_array(rows -> 0 || '{"day": "2025-05-05"}', rows -> 1 || '{"day": "2025-05-06", "phone": "+15551110857", "customer": "Late Lee"}');
select is(pg_temp.save('0a0', 'f02', '00a', 1) ->> 'outcome', 'saved', 'Given a new check, then a second file comes in');
select is((select jsonb_array_length(pg_temp.as('0a0', format('select jobs.list_imports(%L)', pg_temp.u('00a'))))), 2, 'and both are listed');
update customers.customers set company = 'Nina Co' where name = 'New Nina';
select is(pg_temp.undo('0b0', 'f01', '00b') ->> 'outcome', 'not_found', 'Given another business''s import, when it is undone, then not_found');
select is(pg_temp.undo('0a0', 'f01'), '{"outcome": "undone", "jobs": 5, "customers": 0}'::jsonb,
  'Given a customer it added who was edited, when it is undone, then they stay');
select is(
  (select string_agg(concat_ws('|', name, job_count), ' ' order by phone) from customers.customers
    where business_id = pg_temp.u('00a') and deleted_at is null),
  'Known Kevin|1 New Nina|0 Late Lee|1', 'and the customers of other jobs keep theirs');
select is(
  (select concat_ws(' ', count(*) filter (where deleted_at is null), count(*) filter (where deleted_at is not null
     and (address <> 'erased' or num_nonnulls(notes, imported_customer_name, imported_tech_name) > 0))) from jobs.jobs
    where business_id = pg_temp.u('00a')),
  '2 0', 'Given another import, then it stays, and nothing is left of what the undone jobs held');
select is(pg_temp.undo('0a0', 'f01') ->> 'jobs', '5', 'Given it was undone already, then the answer is the same');
select is(pg_temp.undo('0a0', 'f02') ->> 'customers', '1', 'Given the last import, when it is undone, then its new customer goes');
select is(pg_temp.months() || '[]', (select months from before), 'and History is as before');
select is((select count(*)::int from jobs.job_types where business_id = pg_temp.u('00a') and deleted_at is null), 1,
  'and the job type it added goes once no job uses it');

-- Two files with the same new customer, undone in the order they came in.
update file_rows set rows = jsonb_build_array(rows -> 1);
select is(pg_temp.save('0a0', 'f03', '00a', 4) ->> 'outcome', 'saved', 'Given a third file with a new customer');
select is(pg_temp.save('0a0', 'f04', '00a', 5) ->> 'outcome', 'saved', 'and a fourth with one more job of theirs');
select is(pg_temp.undo('0a0', 'f03') ->> 'customers', '0', 'when the third is undone, then they stay for the fourth');
select is(pg_temp.undo('0a0', 'f04') ->> 'customers', '1', 'and go with it, though the third brought them');

select is((select count(*)::int from platform.open_marks), 0, 'and no guard was left open');

select * from finish();
rollback;
