-- B112 acceptance: add, rename, change the price of and archive job types; jobs keep the old name
-- and price. Spec: agent-os/specs/2026-12-15-2100-edit-job-types
-- The API calls these as the role jovi_api, with the caller's token claims set:
--   jobs.add_job_type(business, name, icon, duration_minutes, price_min_cents, price_max_cents)
--     answers {outcome}: added {job_type} | name_taken | full
--   jobs.edit_job_type(business, job_type, changes jsonb)  (keys name, price_min_cents, price_max_cents)
--     answers {outcome}: edited {job_type} | not_found | name_taken | price_range_invalid
--   jobs.archive_job_type(business, job_type)
--     answers {outcome}: archived {archived_at} | not_found
--   jobs.job_type_for_edit(business, job, job_type): like jobs.job_type_for_job, plus the job's
--     own archived type. Answers {outcome}: found {fields} | not_found
-- job_type is shaped like a jobs.list_job_types item.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

create function pg_temp.id(t text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000112' || t)::uuid
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550112100', now()),
  (pg_temp.id('a01'), '+15550112101', now()),
  (pg_temp.id('b00'), '+15550112200', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550112100', 'Olive'),
  (pg_temp.id('a01'), '+15550112101', 'Ann'),
  (pg_temp.id('b00'), '+15550112200', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a0'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('0b0'), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('0a0'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('0a0'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('0b0'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a0'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('0b0'), pg_temp.id('bd0'), key from identity.permissions
  union all
  select pg_temp.id('0a0'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  (pg_temp.id('0a0'), pg_temp.id('a00'), pg_temp.id('ad0'), null),
  (pg_temp.id('0a0'), pg_temp.id('a01'), pg_temp.id('ae0'), 40),
  (pg_temp.id('0b0'), pg_temp.id('b00'), pg_temp.id('bd0'), null);
-- Key Pro: e01 Lockout and e02 Safe opening no job uses; e03 Car lockout (from the pack, with a
-- field) jobs c01 and c02 use; e04 Rekey job c03 uses; e05 is archived; e06 has key lock_out.
-- e09 is Bob's. All with an old updated_at, so a real write shows.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, price_min_cents,
                            price_max_cents, fields, sort, trade_pack, updated_at, deleted_at) values
  (pg_temp.id('e01'), pg_temp.id('0a0'), 'lockout', 'Lockout', 'home', 30, 5000, 10000, '[]', 0, null,
   '2026-01-01', null),
  (pg_temp.id('e02'), pg_temp.id('0a0'), 'safe_opening', 'Safe opening', 'safe', 90, null, null, '[]', 1, null,
   '2026-01-01', null),
  (pg_temp.id('e03'), pg_temp.id('0a0'), 'car_lockout', 'Car lockout', 'car', 30, 9500, 18500,
   '[{"key": "car_make", "label": "Car make", "type": "text", "required": true}]', 2, 'locksmith',
   '2026-01-01', null),
  (pg_temp.id('e04'), pg_temp.id('0a0'), 'rekey', 'Rekey', 'key', 60, null, null, '[]', 3, null,
   '2026-01-01', null),
  (pg_temp.id('e05'), pg_temp.id('0a0'), 'old_safe', 'Old safe', 'safe', 60, null, null, '[]', 5, null,
   '2026-01-01', '2026-02-01'),
  (pg_temp.id('e06'), pg_temp.id('0a0'), 'lock_out', 'Lock-out door', 'lock', 30, null, null, '[]', 4, null,
   '2026-01-01', null),
  (pg_temp.id('e09'), pg_temp.id('0b0'), 'rekey', 'Rekey', 'key', 60, null, null, '[]', 0, null,
   '2026-01-01', null);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('0a0'), '+15551112201', 'Carla', '1 Main St', 3);
-- c01 accepted by Ann (Car lockout), c02 done by Ann today (Car lockout), c03 new (Rekey).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, custom_fields, created_by)
  values
  (pg_temp.id('c01'), pg_temp.id('0a0'), pg_temp.id('f01'), pg_temp.id('e03'), '1 Main St',
   '{"car_make": "Honda"}', pg_temp.id('a00')),
  (pg_temp.id('c02'), pg_temp.id('0a0'), pg_temp.id('f01'), pg_temp.id('e03'), '1 Main St',
   '{"car_make": "Kia"}', pg_temp.id('a00')),
  (pg_temp.id('c03'), pg_temp.id('0a0'), pg_temp.id('f01'), pg_temp.id('e04'), '1 Main St', '{}',
   pg_temp.id('a00'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01')
 where id in (pg_temp.id('c01'), pg_temp.id('c02'));
update jobs.jobs set status = 'on_the_way' where id = pg_temp.id('c02');
update jobs.jobs set status = 'arrived' where id = pg_temp.id('c02');
update jobs.jobs set status = 'done', amount_cents = 15000, payment_method = 'card', paid_to = 'business',
       tech_percent = 40, tech_share_cents = 6000, business_share_cents = 9000,
       closed_at = now(), closed_by = pg_temp.id('a01')
 where id = pg_temp.id('c02');
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- Olive's calls on Key Pro.
create function pg_temp.add(name text, icon text default 'key', price_min integer default null,
                            price_max integer default null) returns jsonb language sql as $$
  select jobs.add_job_type(pg_temp.id('0a0'), add.name, add.icon, 45, add.price_min, add.price_max)
$$;
create function pg_temp.edit(t text, changes jsonb) returns jsonb language sql as $$
  select jobs.edit_job_type(pg_temp.id('0a0'), pg_temp.id(t), changes)
$$;
create function pg_temp.archive(t text) returns jsonb language sql as $$
  select jobs.archive_job_type(pg_temp.id('0a0'), pg_temp.id(t))
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.type_of(type_id uuid) returns jobs.job_types language sql security definer as $$
  select * from jobs.job_types where id = type_id
$$;
create function pg_temp.type_count(business uuid) returns integer language sql security definer as $$
  select count(*)::integer from jobs.job_types where business_id = business
$$;
create function pg_temp.audits_of(type_id uuid, what text) returns integer language sql security definer as $$
  select count(*)::integer from audit.log
   where table_name = 'jobs.job_types' and row_id = type_id and action = 'jobs.job_types.' || what
$$;
create function pg_temp.listed(person uuid) returns setof uuid language plpgsql as $$
begin
  perform pg_temp.as_caller(person);
  return query select (t ->> 'id')::uuid
                 from jsonb_array_elements(jobs.list_job_types(pg_temp.id('0a0'))) t;
  reset role;
end
$$;

-- Permissions

select pg_temp.as_caller(pg_temp.id('a01'));
select ok(
  pg_temp.fails_with($$select pg_temp.add('Garage door')$$, '42501')
  and pg_temp.fails_with($$select pg_temp.edit('e01', '{"name": "Door lockout"}')$$, '42501')
  and pg_temp.fails_with($$select pg_temp.archive('e01')$$, '42501'),
  'Given a tech (no business.manage), when they add, edit or archive a job type, then the database refuses (42501)'
);
reset role;

select pg_temp.as_caller(pg_temp.id('a00'));
select ok(
  pg_temp.fails_with(format('select jobs.add_job_type(%L, %L, %L, 30, null, null)', pg_temp.id('0b0'), 'Garage door', 'key'), '42501')
  and pg_temp.fails_with(format('select jobs.edit_job_type(%L, %L, %L)', pg_temp.id('0b0'), pg_temp.id('e09'), '{"name": "Mine"}'), '42501')
  and pg_temp.fails_with(format('select jobs.archive_job_type(%L, %L)', pg_temp.id('0b0'), pg_temp.id('e09')), '42501'),
  'Given an owner of business A, when they add, edit or archive in business B, then the database refuses (42501)'
);
create temp table cross_edit as select pg_temp.edit('e09', '{"name": "Mine"}') as answer;
create temp table cross_archive as select pg_temp.archive('e09') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from cross_edit), (select answer ->> 'outcome' from cross_archive),
           (pg_temp.type_of(pg_temp.id('e09'))).name, (pg_temp.type_of(pg_temp.id('e09'))).deleted_at is null,
           pg_temp.audits_of(pg_temp.id('e09'), 'update')$$,
  $$values ('not_found', 'not_found', 'Rekey', true, 0)$$,
  'Given a job type of another business, when it is edited or archived, then the answer is not_found and nothing changes'
);

-- Add

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table garage as select pg_temp.add('  Garage door ', 'wrench', 5000, 9000) as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', a.answer -> 'job_type' ->> 'key', a.answer -> 'job_type' ->> 'name',
           a.answer -> 'job_type' ->> 'icon', (a.answer -> 'job_type' ->> 'duration_minutes')::int,
           (a.answer -> 'job_type' ->> 'price_min_cents')::int, (a.answer -> 'job_type' ->> 'price_max_cents')::int,
           a.answer -> 'job_type' -> 'fields', t.fields, t.trade_pack,
           t.sort > (select max(o.sort) from jobs.job_types o
                      where o.business_id = pg_temp.id('0a0') and o.id <> t.id and o.deleted_at is null)
      from garage a, jobs.job_types t where t.id = (a.answer -> 'job_type' ->> 'id')::uuid$$,
  $$values ('added', 'garage_door', 'Garage door', 'wrench', 45, 5000, 9000, '[]'::jsonb, '[]'::jsonb,
            null::text, true)$$,
  'Given an owner, when they add a job type with a name, icon, duration and price range, then it is saved with a key made from the name, no custom fields, sorted after the others'
);
select ok(
  (select (answer -> 'job_type' ->> 'id')::uuid from garage) in (select pg_temp.listed(pg_temp.id('a00'))),
  'Given an owner, when they add a job type, then list_job_types shows it'
);
select is(
  pg_temp.audits_of((select (answer -> 'job_type' ->> 'id')::uuid from garage), 'insert'), 1,
  'Given a job type, when it is added, then the audit log has the change'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table taken as
  select pg_temp.add(' lockout ') as added, pg_temp.edit('e02', '{"name": "LOCKOUT"}') as renamed;
reset role;
select results_eq(
  $$select added ->> 'outcome', renamed ->> 'outcome', pg_temp.type_count(pg_temp.id('0a0')),
           (pg_temp.type_of(pg_temp.id('e02'))).name, (pg_temp.type_of(pg_temp.id('e02'))).updated_at
      from taken$$,
  $$values ('name_taken', 'name_taken', 7, 'Safe opening', '2026-01-01'::timestamptz)$$,
  'Given a live job type named "Lockout", when a type named " lockout " is added or another type is renamed to it, then the answer is name_taken and nothing changes'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table suffixed as select pg_temp.add('Lock out') as second, pg_temp.add('Lock-out') as third;
reset role;
select results_eq(
  $$select second -> 'job_type' ->> 'key', third -> 'job_type' ->> 'key' from suffixed$$,
  $$values ('lock_out_2', 'lock_out_3')$$,
  'Given a live type whose key the new name makes, when the type is added, then its key gets the next free _2, _3 ending'
);

-- Bob Locks holds 200 live job types (e09 plus 199).
insert into jobs.job_types (business_id, key, name, icon, duration_minutes)
  select pg_temp.id('0b0'), 'type_' || n, 'Type ' || n, 'key', 30 from generate_series(1, 199) n;
select pg_temp.as_caller(pg_temp.id('b00'));
create temp table bob_full as
  select jobs.add_job_type(pg_temp.id('0b0'), 'One more', 'key', 30, null, null) as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from bob_full), pg_temp.type_count(pg_temp.id('0b0'))$$,
  $$values ('full', 200)$$,
  'Given a business with 200 live job types, when one more is added, then the answer is full and nothing changes'
);

-- Edit

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table safe_edit as
  select pg_temp.edit('e02', '{"name": "Safe crack", "price_min_cents": 7000, "price_max_cents": 12000}') as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', (a.answer -> 'job_type' ->> 'id')::uuid, a.answer -> 'job_type' ->> 'name',
           t.name, t.price_min_cents, t.price_max_cents, t.deleted_at is null,
           (select count(*)::integer from jobs.job_types where key = 'safe_opening'
               and business_id = pg_temp.id('0a0'))
      from safe_edit a, pg_temp.type_of(pg_temp.id('e02')) t$$,
  $$values ('edited', pg_temp.id('e02'), 'Safe crack', 'Safe crack', 7000, 12000, true, 1)$$,
  'Given a job type no job uses, when it is renamed or its price range changes, then the same row (same id) holds the new values'
);
select is(pg_temp.audits_of(pg_temp.id('e02'), 'update'), 1,
  'Given a job type, when it is edited, then the audit log has the change');

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table car_edit as
  select pg_temp.edit('e03', '{"name": "Auto lockout", "price_min_cents": 10000, "price_max_cents": 20000}') as answer;
reset role;
create temp table car_new as
  select t.* from car_edit a join jobs.job_types t on t.id = (a.answer -> 'job_type' ->> 'id')::uuid;
select results_eq(
  $$select a.answer ->> 'outcome', a.answer -> 'job_type' ->> 'name', n.id <> pg_temp.id('e03'),
           o.deleted_at is not null, o.replaced_by = n.id,
           n.key, n.icon, n.duration_minutes::int, n.fields, n.sort::int, n.trade_pack,
           n.name, n.price_min_cents, n.price_max_cents, n.deleted_at is null
      from car_edit a, car_new n, pg_temp.type_of(pg_temp.id('e03')) o$$,
  $$values ('edited', 'Auto lockout', true, true, true, 'car_lockout', 'car', 30,
            '[{"key": "car_make", "label": "Car make", "type": "text", "required": true}]'::jsonb, 2,
            'locksmith', 'Auto lockout', 10000, 20000, true)$$,
  'Given a job type a job uses, when it is renamed or its price range changes, then the old row is archived with replaced_by naming a new row with the same key, icon, duration, fields and sort, and the new values; the answer is the new row'
);

select results_eq(
  $$select o.name, o.price_min_cents, o.price_max_cents,
           (select j.job_type_id from jobs.jobs j where j.id = pg_temp.id('c01'))
      from pg_temp.type_of(pg_temp.id('e03')) o$$,
  $$values ('Car lockout', 9500, 18500, pg_temp.id('e03'))$$,
  'Given a renamed job type, when the old job is read, then the old type''s price range stays on the old row'
);

-- What each reader shows for the old jobs: board and work view (c01), ledger line and month
-- breakdown (c02, done), notification title (c01).
select pg_temp.as_caller(pg_temp.id('a00'));
create temp table olive_board as select jobs.board(pg_temp.id('0a0')) as answer;
select pg_temp.as_caller(pg_temp.id('a01'));
create temp table ann_reads as
  select jobs.work_view(pg_temp.id('0a0'), pg_temp.id('c01')) as work,
         ledger.job_line(pg_temp.id('0a0'), pg_temp.id('c02')) as line;
-- The title helper runs inside a definer function; call it as the owner with Olive's claims.
select pg_temp.as_caller(pg_temp.id('a00'));
reset role;
create temp table olive_title as
  select jobs.title_seen_by_caller(pg_temp.id('0a0'), pg_temp.id('c01')) as title;
select results_eq(
  $$select jsonb_path_query_first((select answer from olive_board), '$.** ? (@.id == $job).job_type.name',
                                  jsonb_build_object('job', pg_temp.id('c01')::text)) #>> '{}',
           (select work -> 'job_type' ->> 'name' from ann_reads),
           (select line -> 'line' ->> 'job_type_name' from ann_reads),
           (select d.job_type_name from jobs.done_in(pg_temp.id('0a0'), now() - interval '1 day',
                                                     now() + interval '1 day') d
             where d.id = pg_temp.id('c02')),
           (select title from olive_title)$$,
  $$values ('Car lockout', 'Car lockout', 'Car lockout', 'Car lockout', 'Car lockout')$$,
  'Given a renamed job type, when the old job is read (board, work view, ledger line, month breakdown, notification title), then it shows the old name'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table same_values as
  select pg_temp.edit('e04', '{"name": "Rekey"}') as used,
         pg_temp.edit('e01', '{"name": "Lockout", "price_min_cents": 5000, "price_max_cents": 10000}') as unused;
reset role;
select results_eq(
  $$select used ->> 'outcome', (used -> 'job_type' ->> 'id')::uuid,
           unused ->> 'outcome', (unused -> 'job_type' ->> 'id')::uuid,
           (select count(*)::integer from jobs.job_types where business_id = pg_temp.id('0a0') and key = 'rekey'),
           (pg_temp.type_of(pg_temp.id('e04'))).updated_at, (pg_temp.type_of(pg_temp.id('e01'))).updated_at,
           pg_temp.audits_of(pg_temp.id('e04'), 'update') + pg_temp.audits_of(pg_temp.id('e01'), 'update')
      from same_values$$,
  $$values ('edited', pg_temp.id('e04'), 'edited', pg_temp.id('e01'), 1,
            '2026-01-01'::timestamptz, '2026-01-01'::timestamptz, 0)$$,
  'Given a job type, when an edit sends the values it already has, then nothing is written (no new row, no updated_at change, no audit row)'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table bad_range as
  select pg_temp.edit('e01', '{"price_min_cents": 15000}') as min_up,
         pg_temp.edit('e01', '{"price_max_cents": 1000}') as max_down;
reset role;
select results_eq(
  $$select min_up ->> 'outcome', max_down ->> 'outcome', t.price_min_cents, t.price_max_cents, t.updated_at
      from bad_range, pg_temp.type_of(pg_temp.id('e01')) t$$,
  $$values ('price_range_invalid', 'price_range_invalid', 5000, 10000, '2026-01-01'::timestamptz)$$,
  'Given a price change that leaves min above max, when it is sent, then the answer is price_range_invalid and nothing changes'
);

-- Archive

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table rekey_archive as select pg_temp.archive('e04') as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', (a.answer ->> 'archived_at')::timestamptz = t.deleted_at
      from rekey_archive a, pg_temp.type_of(pg_temp.id('e04')) t$$,
  $$values ('archived', true)$$,
  'Given a job type, when it is archived, then the answer is archived with its archived_at'
);
select ok(
  pg_temp.id('e04') not in (select pg_temp.listed(pg_temp.id('a00'))),
  'Given a job type, when it is archived, then list_job_types leaves it out'
);
select pg_temp.as_caller(pg_temp.id('a00'));
create temp table archived_uses as
  select jobs.create_job(gen_random_uuid(), pg_temp.id('0a0'), '+15551112299', null, '5 Elm St',
                         pg_temp.id('e04'), null, false, null, null, null, '{}', true) as created,
         jobs.edit_job(pg_temp.id('0a0'), pg_temp.id('c01'),
                       jsonb_build_object('job_type_id', pg_temp.id('e04'), 'custom_fields', '{}'::jsonb)) as edited;
reset role;
select results_eq(
  $$select created ->> 'outcome', edited ->> 'outcome',
           (select job_type_id from jobs.jobs where id = pg_temp.id('c03'))
      from archived_uses$$,
  $$values ('unknown_job_type', 'unknown_job_type', pg_temp.id('e04'))$$,
  'Given a job type, when it is archived, then a new job or a job edit to it answers unknown_job_type, and jobs that use it keep it'
);
select ok(
  pg_temp.audits_of(pg_temp.id('e04'), 'update') = 1
  and (select 'deleted_at' = any (changed_columns) from audit.log
        where row_id = pg_temp.id('e04') and action = 'jobs.job_types.update'),
  'Given a job type, when it is archived, then the audit log has the change'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table rekey_again as select pg_temp.archive('e04') as answer;
reset role;
select results_eq(
  $$select b.answer ->> 'outcome', (b.answer ->> 'archived_at')::timestamptz = (a.answer ->> 'archived_at')::timestamptz,
           pg_temp.audits_of(pg_temp.id('e04'), 'update')
      from rekey_again b, rekey_archive a$$,
  $$values ('archived', true, 1)$$,
  'Given an archived job type, when it is archived again, then the answer has the same archived_at and nothing is written'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table archived_edits as
  select pg_temp.edit('e04', '{"name": "Rekey all"}') as rekey,
         pg_temp.edit('e05', '{"name": "New safe"}') as old_safe,
         pg_temp.edit('e03', '{"name": "Car lockout again"}') as replaced,
         jobs.edit_job_type(pg_temp.id('0a0'), gen_random_uuid(), '{"name": "Nothing"}') as missing,
         jobs.archive_job_type(pg_temp.id('0a0'), gen_random_uuid()) as missing_archive;
reset role;
select results_eq(
  $$select rekey ->> 'outcome', old_safe ->> 'outcome', replaced ->> 'outcome', missing ->> 'outcome',
           missing_archive ->> 'outcome', (pg_temp.type_of(pg_temp.id('e04'))).name
      from archived_edits$$,
  $$values ('not_found', 'not_found', 'not_found', 'not_found', 'not_found', 'Rekey')$$,
  'Given an archived job type, when it is edited, then the answer is not_found'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table replaced_before as
  select o.deleted_at, pg_temp.audits_of(pg_temp.id('e03'), 'update') as audits
    from pg_temp.type_of(pg_temp.id('e03')) o;
create temp table replaced_archive as
  select pg_temp.archive('e03') as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', o.deleted_at = b.deleted_at, o.replaced_by is not null,
           pg_temp.audits_of(pg_temp.id('e03'), 'update') = b.audits
      from replaced_archive a, replaced_before b, pg_temp.type_of(pg_temp.id('e03')) o$$,
  $$values ('not_found', true, true, true)$$,
  'Given a job type replaced by a newer version, when the old version is archived, then the answer is not_found and nothing is written'
);

-- Open jobs keep their own version

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table own_type as
  select jobs.edit_job(pg_temp.id('0a0'), pg_temp.id('c01'),
                       jsonb_build_object('job_type_id', pg_temp.id('e03'),
                                          'custom_fields', '{"car_make": "Ford"}'::jsonb)) as renamed,
         jobs.edit_job(pg_temp.id('0a0'), pg_temp.id('c03'),
                       jsonb_build_object('job_type_id', pg_temp.id('e04'), 'custom_fields', '{}'::jsonb)) as archived;
reset role;
select results_eq(
  $$select renamed ->> 'outcome', archived ->> 'outcome',
           (select job_type_id from jobs.jobs where id = pg_temp.id('c01')),
           (select custom_fields from jobs.jobs where id = pg_temp.id('c01')),
           (select job_type_id from jobs.jobs where id = pg_temp.id('c03'))
      from own_type$$,
  $$values ('edited', 'edited', pg_temp.id('e03'), '{"car_make": "Ford"}'::jsonb, pg_temp.id('e04'))$$,
  'Given an open job whose type was renamed or archived, when the job''s custom fields are edited with its own job type, then the edit is saved and the job keeps that type'
);

select pg_temp.as_caller(pg_temp.id('a00'));
create temp table for_edit as
  select jobs.job_type_for_edit(pg_temp.id('0a0'), pg_temp.id('c01'), pg_temp.id('e03')) as own,
         jobs.job_type_for_edit(pg_temp.id('0a0'), pg_temp.id('c01'), pg_temp.id('e04')) as other_archived,
         jobs.job_type_for_edit(pg_temp.id('0a0'), pg_temp.id('c01'), pg_temp.id('e01')) as live;
reset role;
select results_eq(
  $$select own ->> 'outcome', own -> 'fields' -> 0 ->> 'key', other_archived ->> 'outcome',
           live ->> 'outcome'
      from for_edit$$,
  $$values ('found', 'car_make', 'not_found', 'found')$$,
  'Given an open job whose type was renamed, when its fields are read for an edit, then its own archived type answers its fields, another archived type answers not_found'
);

select is(
  (select count(*)::integer from pg_proc p
    where p.pronamespace = 'jobs'::regnamespace
      and p.proname in ('add_job_type', 'edit_job_type', 'archive_job_type', 'job_type_for_edit')
      and p.prosecdef
      and has_function_privilege('jovi_api', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')),
  4,
  'Given the job type functions, when their grants are read, then they are security definer and granted to jovi_api only'
);

select * from finish();
rollback;
