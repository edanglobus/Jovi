-- B413 acceptance: Today refreshes live on questions, settle-ups and availability.
-- Spec: agent-os/specs/2026-12-22-2101-today-live-signals
-- "Signals" means: jobs.board_changes is cleared, the write runs, and only that business's row is
-- back. Each check also reads the write's own result, so a write that did nothing can't pass.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
-- Signals run at commit (B420); this test is one transaction, so they run at once here.
set constraints all immediate;

-- Olive owns Key Pro (A), Ann (30%) is its tech. Bob owns Bob Locks (B).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000b41300a0', '+15550413010', now()),
  ('00000000-0000-0000-0000-0000b41300a1', '+15550413011', now()),
  ('00000000-0000-0000-0000-0000b41300b0', '+15550413020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000b41300a0', '+15550413010', 'Olive'),
  ('00000000-0000-0000-0000-0000b41300a1', '+15550413011', 'Ann'),
  ('00000000-0000-0000-0000-0000b41300b0', '+15550413020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-0000b413000a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-0000b413000b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000b41300ad', '00000000-0000-0000-0000-0000b413000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000b41300ae', '00000000-0000-0000-0000-0000b413000a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000b41300bd', '00000000-0000-0000-0000-0000b413000b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-0000b413000a'::uuid, '00000000-0000-0000-0000-0000b41300ad'::uuid, key from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000b413000b', '00000000-0000-0000-0000-0000b41300bd', key from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000b413000a', '00000000-0000-0000-0000-0000b41300ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000b413000a', '00000000-0000-0000-0000-0000b41300a0', '00000000-0000-0000-0000-0000b41300ad', null),
  ('00000000-0000-0000-0000-0000b413000a', '00000000-0000-0000-0000-0000b41300a1', '00000000-0000-0000-0000-0000b41300ae', 30),
  ('00000000-0000-0000-0000-0000b413000b', '00000000-0000-0000-0000-0000b41300b0', '00000000-0000-0000-0000-0000b41300bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000b41300e1', '00000000-0000-0000-0000-0000b413000a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name) values
  ('00000000-0000-0000-0000-0000b41300f1', '00000000-0000-0000-0000-0000b413000a', '+15551413000', 'Carla');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000b41300' || n)::uuid, '00000000-0000-0000-0000-0000b413000a', '00000000-0000-0000-0000-0000b41300f1', '00000000-0000-0000-0000-0000b41300e1', '1 Main St', '00000000-0000-0000-0000-0000b41300a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) n;

grant usage on schema extensions to jovi_api;

create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000b413000a'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000b41300a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000b41300a1'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000b41300b0'::uuid $$;
create function pg_temp.job(n text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000b41300' || n)::uuid $$;

-- Runs as one person: through the API (jovi_api), or reading like Realtime does (authenticated).
create function pg_temp.act_as(person uuid, db_role text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute format('set local role %I', db_role);
end
$$;
create function pg_temp.as_db_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

-- The names of the businesses that signalled since the last clear.
create function pg_temp.clear_signals() returns void language sql security definer as $$
  delete from jobs.board_changes
$$;
create function pg_temp.signals() returns text language sql security definer as $$
  select coalesce(string_agg(b.name, ', ' order by b.name), 'none')
    from jobs.board_changes c join identity.businesses b on b.id = c.business_id
$$;

create function pg_temp.ask(n text) returns text language sql as $$
  select ledger.ask_fix(pg_temp.key_pro(), pg_temp.job(n), 'wrong_price', 'Customer paid $120') ->> 'outcome'
$$;
create function pg_temp.settle_ann() returns text language sql as $$
  select ledger.close_settlement(pg_temp.key_pro(), pg_temp.ann()) ->> 'outcome'
$$;
create function pg_temp.take_offers(available boolean) returns text language sql as $$
  select dispatch.set_availability(pg_temp.key_pro(), available) ->> 'available'
$$;
create function pg_temp.saved_choice() returns text language sql security definer as $$
  select coalesce((select a.available::text from dispatch.availability a
                    where a.business_id = pg_temp.key_pro() and a.tech_id = pg_temp.ann()), 'no row')
$$;

-- Ann closes a $100 card job at 30%, paid to the business. The caller must be Ann.
create function pg_temp.close_done(n text) returns text language sql as $$
  select jobs.close_job(pg_temp.key_pro(), pg_temp.job(n), 'done', jsonb_build_object(
    'amount_cents', 10000, 'parts', '[]'::jsonb, 'payment_method', 'card', 'paid_to', 'business',
    'tech_percent', 30, 'tech_share_cents', 3000, 'business_share_cents', 7000,
    'balance_change_cents', 3000), null) ->> 'outcome'
$$;

-- Ann walks every job to arrived and closes c1 to c6 as done. c7 waits for the Permissions part.
update jobs.jobs set tech_id = pg_temp.ann(), status = 'accepted' where business_id = pg_temp.key_pro();
update jobs.jobs set status = 'on_the_way' where business_id = pg_temp.key_pro();
update jobs.jobs set status = 'arrived' where business_id = pg_temp.key_pro();
select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.close_done(n) from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) n;

-- Questions

select pg_temp.clear_signals();
create temp table asked as select pg_temp.ask('c1') as outcome;
select pg_temp.as_db_owner();
select is(
  array[(select outcome from asked), pg_temp.signals()],
  array['asked', 'Key Pro'],
  'Given a done job, when its tech asks for a fix, then their business signals'
);

select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.clear_signals();
create temp table asked_again as select pg_temp.ask('c1') as outcome;
select pg_temp.as_db_owner();
select is(
  array[(select outcome from asked_again), pg_temp.signals()],
  array['fix_already_asked', 'none'],
  'Given an open ask, when the tech asks again, then nothing signals'
);

-- One open ask each for the lines below, which write as the database owner. The app answers an ask
-- through a correction, which also writes the job; this is the ask's own signal, without the job.
select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.ask(n) from unnest(array['c2', 'c3', 'c4', 'c5']) n;
select pg_temp.as_db_owner();

select pg_temp.clear_signals();
with answered as (
  update ledger.fix_requests f set answered_at = now(), answered_entry_id = e.id
    from ledger.entries e
   where f.job_id = pg_temp.job('c2') and e.job_id = f.job_id
  returning f.id)
select count(*) as rows into temp table answered_rows from answered;
select is(
  array[(select rows::text from answered_rows), pg_temp.signals()],
  array['1', 'Key Pro'],
  'Given an open ask, when it is marked answered, then its business signals'
);

select pg_temp.clear_signals();
with removed as (
  update ledger.fix_requests set deleted_at = now() where job_id = pg_temp.job('c3') returning id)
select count(*) as rows into temp table soft_deleted_rows from removed;
select is(
  array[(select rows::text from soft_deleted_rows), pg_temp.signals()],
  array['1', 'Key Pro'],
  'Given an open ask, when it is soft deleted, then its business signals'
);

select pg_temp.clear_signals();
with removed as (
  delete from ledger.fix_requests where job_id = pg_temp.job('c4') returning id)
select count(*) as rows into temp table hard_deleted_rows from removed;
select is(
  array[(select rows::text from hard_deleted_rows), pg_temp.signals()],
  array['1', 'Key Pro'],
  'Given an ask, when it is hard deleted, then its business signals'
);

select pg_temp.clear_signals();
with erased as (
  update ledger.fix_requests set note = null
   where job_id = pg_temp.job('c5') and note is not null returning id)
select count(*) as rows into temp table erased_rows from erased;
select is(
  array[(select rows::text from erased_rows), pg_temp.signals()],
  array['1', 'none'],
  'Given an ask with a note, when only the note is cleared (erase), then nothing signals'
);

-- Settle-ups

select pg_temp.act_as(pg_temp.olive(), 'jovi_api');
select pg_temp.clear_signals();
create temp table settled as select pg_temp.settle_ann() as outcome;
select pg_temp.as_db_owner();
select is(
  array[(select outcome from settled), pg_temp.signals()],
  array['closed', 'Key Pro'],
  'Given a tech with entries not settled, when the owner settles up, then the business signals'
);

select pg_temp.act_as(pg_temp.olive(), 'jovi_api');
select pg_temp.clear_signals();
create temp table settled_again as select pg_temp.settle_ann() as outcome;
select pg_temp.as_db_owner();
select is(
  array[(select outcome from settled_again), pg_temp.signals()],
  array['nothing_to_settle', 'none'],
  'Given a tech with nothing to settle, when the owner settles up, then nothing signals'
);

select pg_temp.act_as(pg_temp.olive(), 'jovi_api');
select pg_temp.clear_signals();
create temp table corrected as
  select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job('c6'), jsonb_build_object(
    'amount_cents', 20000, 'tech_share_cents', 6000, 'business_share_cents', 14000,
    'balance_change_cents', 6000, 'reason', 'Price fixed')) ->> 'correction_cents' as cents;
select pg_temp.as_db_owner();
select is(
  array[(select cents from corrected), pg_temp.signals()],
  array['3000', 'Key Pro'],
  'Given a done job, when the owner corrects its amount, then the business signals'
);

-- Availability

create temp table choice_before as select pg_temp.saved_choice() as saved;
select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.clear_signals();
select pg_temp.take_offers(false);
select pg_temp.as_db_owner();
select is(
  array[(select saved from choice_before), pg_temp.saved_choice(), pg_temp.signals()],
  array['no row', 'false', 'Key Pro'],
  'Given a tech with no saved choice, when they turn offers off, then their business signals'
);

select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.clear_signals();
select pg_temp.take_offers(true);
select pg_temp.as_db_owner();
select is(
  array[pg_temp.saved_choice(), pg_temp.signals()],
  array['true', 'Key Pro'],
  'Given a tech who is off, when they turn offers on, then their business signals'
);

select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.take_offers(false);
select pg_temp.clear_signals();
select pg_temp.take_offers(false);
select pg_temp.as_db_owner();
select is(
  array[pg_temp.saved_choice(), pg_temp.signals()],
  array['false', 'none'],
  'Given a tech who is off, when they save off again, then nothing signals'
);

select pg_temp.clear_signals();
delete from dispatch.availability where business_id = pg_temp.key_pro() and tech_id = pg_temp.ann();
select is(
  array[pg_temp.saved_choice(), pg_temp.signals()],
  array['no row', 'Key Pro'],
  'Given a tech who is off, when their row is deleted, then their business signals'
);

-- Permissions: Ann closes c7, then a question, a settle-up and an availability change of hers
-- are the only writes since the clear.

select pg_temp.act_as(pg_temp.ann(), 'jovi_api');
select pg_temp.close_done('c7');
select pg_temp.clear_signals();
select pg_temp.ask('c7');
select pg_temp.take_offers(false);
select pg_temp.act_as(pg_temp.olive(), 'jovi_api');
select pg_temp.settle_ann();

create function pg_temp.rows_seen() returns text language sql as $$
  select coalesce(string_agg(c.business_id::text, ', '), 'none') from jobs.board_changes c
$$;
select pg_temp.act_as(pg_temp.olive(), 'authenticated');
create temp table seen_by_olive as select pg_temp.rows_seen() as seen;
select pg_temp.act_as(pg_temp.bob(), 'authenticated');
create temp table seen_by_bob as select pg_temp.rows_seen() as seen;
select pg_temp.act_as(pg_temp.ann(), 'authenticated');
create temp table seen_by_ann as select pg_temp.rows_seen() as seen;
select pg_temp.as_db_owner();

select is(
  array[(select seen from seen_by_olive), (select seen from seen_by_bob)],
  array[pg_temp.key_pro()::text, 'none'],
  'Given a question, a settle-up and an availability change in business A, when the owner of A reads `jobs.board_changes`, then they see A''s row, and the owner of B sees none of it'
);

-- The first value proves there is a row to hide.
select is(
  array[pg_temp.signals(), (select seen from seen_by_ann)],
  array['Key Pro', 'none'],
  'Given the same, when the tech who asked, was settled or changed availability reads it, then they see no row'
);

select is(
  (select array_agg(k order by k) from jobs.board_changes c, jsonb_object_keys(to_jsonb(c)) k),
  array['business_id', 'changed_at'],
  'Given the same, when the row is read, then it has `business_id` and `changed_at` only'
);

select is(
  (select array_agg(format('%s.%s', schemaname, tablename) order by schemaname, tablename)
     from pg_publication_tables where pubname = 'supabase_realtime'),
  array['jobs.board_changes'],
  'Given the `supabase_realtime` publication, when it is read, then `jobs.board_changes` is still its only table'
);

select * from finish();
rollback;
