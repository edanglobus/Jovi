-- B70 acceptance: the owner fixes a settled job's amount with a new correction entry; the closed
-- settlement never changes and the next "Close week" takes the correction.
-- Spec: agent-os/specs/2026-12-15-0450-settled-fix
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%); Ann (30%) is its
-- tech. Bob owns Bob Locks and does his own jobs.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000b70a0', '+15550007010', now()),
  ('00000000-0000-0000-0000-0000000b70a1', '+15550007011', now()),
  ('00000000-0000-0000-0000-0000000b70b0', '+15550007020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000b70a0', '+15550007010', 'Olive'),
  ('00000000-0000-0000-0000-0000000b70a1', '+15550007011', 'Ann'),
  ('00000000-0000-0000-0000-0000000b70b0', '+15550007020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-0000000b700a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-0000000b700b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000b70ad', '00000000-0000-0000-0000-0000000b700a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000b70ae', '00000000-0000-0000-0000-0000000b700a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000b70bd', '00000000-0000-0000-0000-0000000b700b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-0000000b700a'::uuid, '00000000-0000-0000-0000-0000000b70ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000000b700b', '00000000-0000-0000-0000-0000000b70bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000000b700a', '00000000-0000-0000-0000-0000000b70ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000000b700a', '00000000-0000-0000-0000-0000000b70a0', '00000000-0000-0000-0000-0000000b70ad', null),
  ('00000000-0000-0000-0000-0000000b700a', '00000000-0000-0000-0000-0000000b70a1', '00000000-0000-0000-0000-0000000b70ae', 30),
  ('00000000-0000-0000-0000-0000000b700b', '00000000-0000-0000-0000-0000000b70b0', '00000000-0000-0000-0000-0000000b70bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000b70e1', '00000000-0000-0000-0000-0000000b700a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000b70e3', '00000000-0000-0000-0000-0000000b700b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000b70f1', '00000000-0000-0000-0000-0000000b700a', '+15551117000', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000b70f3', '00000000-0000-0000-0000-0000000b700b', '+15553337000', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000b70' || n)::uuid, '00000000-0000-0000-0000-0000000b700a',
         '00000000-0000-0000-0000-0000000b70f1', '00000000-0000-0000-0000-0000000b70e1', '1 Main St',
         '00000000-0000-0000-0000-0000000b70a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c6']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000b70c0', '00000000-0000-0000-0000-0000000b700b', '00000000-0000-0000-0000-0000000b70f3',
   '00000000-0000-0000-0000-0000000b70e3', '9 Elm St', '00000000-0000-0000-0000-0000000b70b0');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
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

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000b70' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b700a'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b700b'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b70a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b70a1'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b70b0'::uuid $$;

-- The database owner walks a job along legal moves.
create function pg_temp.walk(n text, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.job(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.job(n);
  end loop;
end
$$;

-- Money as the API sends it on close.
create function pg_temp.money(amount bigint, parts jsonb, method text, paid_to text, percent int,
                              tech_share bigint, business_share bigint) returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', amount, 'parts', parts, 'payment_method', method, 'paid_to', paid_to,
    'tech_percent', percent, 'tech_share_cents', tech_share, 'business_share_cents', business_share,
    'balance_change_cents', case paid_to when 'tech' then 0 - business_share else tech_share end)
$$;

-- A correction of a job of the business as the current caller.
create function pg_temp.correct_in(business uuid, n text, amount bigint, tech_share bigint,
                                   business_share bigint, move bigint) returns jsonb language sql as $$
  select jobs.correct_amount(business, pg_temp.job(n),
    jsonb_build_object('amount_cents', amount, 'tech_share_cents', tech_share,
                       'business_share_cents', business_share, 'balance_change_cents', move,
                       'reason', 'Price fixed'))
$$;
create function pg_temp.correct(n text, amount bigint, tech_share bigint, business_share bigint,
                                move bigint) returns jsonb language sql as $$
  select pg_temp.correct_in(pg_temp.key_pro(), n, amount, tech_share, business_share, move)
$$;

create function pg_temp.settle(business uuid, tech uuid) returns jsonb language sql as $$
  select ledger.close_settlement(business, tech)
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.moves(n text) returns text[] language sql security definer as $$
  select coalesce(array_agg(format('%s %s', e.kind, e.cents) order by e.kind desc, e.cents), '{}')
    from ledger.entries e where e.job_id = pg_temp.job(n)
$$;
create function pg_temp.move_sum(n text) returns bigint language sql security definer as $$
  select sum(e.cents)::bigint from ledger.entries e where e.job_id = pg_temp.job(n)
$$;
-- The job's correction entries no settlement holds.
create function pg_temp.open_corrections(n text) returns bigint language sql security definer as $$
  select count(*) from ledger.entries e
   where e.job_id = pg_temp.job(n) and e.kind = 'correction'
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
$$;
create function pg_temp.correction_ids(n text) returns uuid[] language sql security definer as $$
  select coalesce(array_agg(e.id order by e.id), '{}') from ledger.entries e
   where e.job_id = pg_temp.job(n) and e.kind = 'correction'
$$;
create function pg_temp.settled_ids(settlement uuid) returns uuid[] language sql security definer as $$
  select coalesce(array_agg(se.entry_id order by se.entry_id), '{}') from ledger.settlement_entries se
   where se.settlement_id = settled_ids.settlement
$$;
create function pg_temp.balance_of(answer jsonb, tech uuid) returns text language sql as $$
  select b ->> 'balance_cents' from jsonb_array_elements(answer) b where b ->> 'tech_id' = tech::text
$$;
-- Lines as a sorted set: entries written in one transaction share created_at.
create function pg_temp.line_set(answer jsonb) returns text[] language sql as $$
  -- Sorted by the text, so the check does not depend on the page order.
  select coalesce(array_agg(format('%s %s', l ->> 'kind', l ->> 'cents')
                            order by format('%s %s', l ->> 'kind', l ->> 'cents')), '{}')
    from jsonb_array_elements(answer -> 'entries') l
$$;

-- Ann's week, all at 30%:
-- c1 $100 card to the business, $10 parts of the business: shares 2700/7300, move +2700.
-- c2 $200 cash to Ann: shares 6000/14000, move -14000.
-- c3 $100 card to the business: move +3000. c4 the same: move +3000.
-- First settlement: 2700 - 14000 + 3000 + 3000 = -5300, 4 entries.
-- Then c6 $50 card to the business (move +1500) stays open. Bob closes and settles c0 himself.
select pg_temp.walk(n, pg_temp.ann(), array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c3', 'c4', 'c6']) n;
select pg_temp.walk('c0', pg_temp.bob(), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller(pg_temp.olive());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c1'), 'done', pg_temp.money(10000,
  '[{"name": "Screws", "quantity": 1, "cost_cents": 1000, "paid_by": "business"}]', 'card', 'business', 30, 2700, 7300), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c2'), 'done', pg_temp.money(20000, '[]', 'cash', 'tech', 30, 6000, 14000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c3'), 'done', pg_temp.money(10000, '[]', 'card', 'business', 30, 3000, 7000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c4'), 'done', pg_temp.money(10000, '[]', 'card', 'business', 30, 3000, 7000), null);
create temp table first_week as select pg_temp.settle(pg_temp.key_pro(), pg_temp.ann()) as answer;
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c6'), 'done', pg_temp.money(5000, '[]', 'card', 'business', 30, 1500, 3500), null);
create temp table first_week_before as select
  ledger.settlement_view(pg_temp.key_pro(), (select (answer -> 'settlement' ->> 'id')::uuid from first_week)) as opened;
select pg_temp.as_caller(pg_temp.bob());
select jobs.close_job(pg_temp.bob_locks(), pg_temp.job('c0'), 'done', pg_temp.money(8000, '[]', 'cash', 'tech', 35, 2800, 5200), null);
select pg_temp.settle(pg_temp.bob_locks(), pg_temp.bob());

-- Reading for a correction

select pg_temp.as_caller(pg_temp.olive());
select is(
  jobs.correct_view(pg_temp.key_pro(), pg_temp.job('c1')),
  '{"outcome": "ready", "tech_percent": 30, "paid_to": "business", "parts": [{"cost_cents": 1000, "paid_by": "business"}], "tech_shares_tax": false, "tax_basis_points": null}'::jsonb,
  'Given a settled job, when it is read through jobs.correct_view, then the answer is ready with its percent, payer and parts'
);

-- Correct c1 to $200: shares 5700/14300, move +5700, correction 5700 - 2700 = +3000.

create temp table c1_fix as select pg_temp.correct('c1', 20000, 5700, 14300, 5700) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from c1_fix), (select answer ->> 'correction_cents' from c1_fix),
        array_to_string(pg_temp.moves('c1'), ', '), pg_temp.open_corrections('c1')::text],
  array['corrected', '3000', 'job 2700, correction 3000', '1'],
  'Given a settled job corrected, when the ledger is read, then one new correction entry holds the new move minus all the job''s moves so far (settled ones included), and no settlement holds it'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table ann_reads as select
  ledger.balances(pg_temp.key_pro()) as balances,
  ledger.entries_page(pg_temp.key_pro(), pg_temp.ann(), null, null, 25) as lines;
select pg_temp.as_caller(pg_temp.olive());
select is(
  array[pg_temp.balance_of((select balances from ann_reads), pg_temp.ann()),
        array_to_string(pg_temp.line_set((select lines from ann_reads)), ', '),
        pg_temp.balance_of(ledger.balances(pg_temp.key_pro()), pg_temp.ann())],
  array['4500', 'correction 3000, job 1500', '4500'],
  'Given a settled job corrected, when the tech''s balance and lines are read, then the balance is the correction cents (plus any other open entries) and the lines show the correction; the owner sees the same number'
);

create temp table first_week_after as select
  ledger.settlement_view(pg_temp.key_pro(), (select (answer -> 'settlement' ->> 'id')::uuid from first_week)) as opened;
select is(
  array[(select answer ->> 'outcome' from c1_fix),
        (select opened -> 'settlement' ->> 'amount_cents' from first_week_after),
        (select opened -> 'settlement' ->> 'entry_count' from first_week_after),
        jsonb_array_length((select opened -> 'entries' from first_week_after))::text,
        ((select opened from first_week_after) = (select opened from first_week_before))::text],
  array['corrected', '-5300', '4', '4', 'true'],
  'Given a settled job corrected, when the old settlement is opened, then its amount, entry count and entries are exactly as before'
);

-- c4 is corrected once now, to $200 (move +6000, correction +3000), before the next week closes.
create temp table c4_first as select pg_temp.correct('c4', 20000, 6000, 14000, 6000) as answer;
create temp table second_week as select pg_temp.settle(pg_temp.key_pro(), pg_temp.ann()) as answer;
select is(
  array[(select answer ->> 'outcome' from second_week), (select answer -> 'settlement' ->> 'amount_cents' from second_week),
        (select answer -> 'settlement' ->> 'entry_count' from second_week),
        (pg_temp.correction_ids('c1') <@ pg_temp.settled_ids((select (answer -> 'settlement' ->> 'id')::uuid from second_week)))::text,
        (cardinality(pg_temp.correction_ids('c1')) = 1)::text,
        pg_temp.balance_of(ledger.balances(pg_temp.key_pro()), pg_temp.ann())],
  array['closed', '7500', '3', 'true', 'true', '0'],
  'Given a settled job corrected, when the owner closes the tech''s next week, then the new settlement takes the correction entry and the balance is 0 again'
);

-- c4 again, to $300 (move +9000), after that week closed.
create temp table c4_second as select pg_temp.correct('c4', 30000, 9000, 21000, 9000) as answer;
select is(
  array[(select answer ->> 'correction_cents' from c4_first), (select answer ->> 'correction_cents' from c4_second),
        pg_temp.move_sum('c4')::text, array_to_string(pg_temp.moves('c4'), ', ')],
  array['3000', '3000', '9000', 'job 3000, correction 3000, correction 3000'],
  'Given a settled job corrected twice (once before and once after another week closes), when the ledger is read, then the job''s moves add up to the last amount''s move'
);

-- c3 refunded to $50 card to the business (move +1500, correction -1500), then saved the same.
create temp table c3_fix as select
  pg_temp.correct('c3', 5000, 1500, 3500, 1500) ->> 'correction_cents' as refund;
create temp table c3_same as select
  pg_temp.correct('c3', 5000, 1500, 3500, 1500) as answer;
select is(
  array[(select refund from c3_fix), (select answer ->> 'outcome' from c3_same),
        (select answer ->> 'correction_cents' from c3_same), array_to_string(pg_temp.moves('c3'), ', ')],
  array['-1500', 'corrected', '0', 'job 3000, correction -1500'],
  'Given a settled job, when the owner corrects it to a lower amount (a refund), paid to the business, then the correction cents are negative (the tech''s share went down); with the same amount, no entry is written and the answer is 0'
);

-- c2 cash to Ann, to $300: shares 9000/21000, Ann owes 21000, correction -21000 + 14000 = -7000.
create temp table c2_fix as select
  pg_temp.fails_with($q$select pg_temp.correct('c2', 30000, 9000, 21000, 9000)$q$, '22023') as wrong_payer,
  pg_temp.correct('c2', 30000, 9000, 21000, -21000) as answer;
select is(
  array[(select wrong_payer::text from c2_fix), (select answer ->> 'outcome' from c2_fix),
        (select answer ->> 'correction_cents' from c2_fix), array_to_string(pg_temp.moves('c2'), ', ')],
  array['true', 'corrected', '-7000', 'job -14000, correction -7000'],
  'Given a settled job where the tech was paid (cash), when it is corrected, then the correction follows the payer rule (the tech owes the business its share) like an unsettled job'
);

select pg_temp.as_owner();
select is(
  array[(select format('%s>%s', before ->> 'amount_cents', after ->> 'amount_cents')
           from audit.log where table_name = 'jobs.jobs' and row_id = pg_temp.job('c1')
            and 'amount_cents' = any (changed_columns) and before ->> 'amount_cents' is not null),
        (select format('%s %s', after ->> 'kind', after ->> 'cents') from audit.log
          where table_name = 'ledger.entries' and after ->> 'kind' = 'correction'
            and after ->> 'job_id' = pg_temp.job('c1')::text)],
  array['10000>20000', 'correction 3000'],
  'Given a settled job corrected, when the audit log is read, then it has the job''s amount before and after and the new correction entry'
);

-- Permissions

select pg_temp.as_caller(pg_temp.ann());
select ok(
  pg_temp.fails_with($q$select pg_temp.correct('c2', 40000, 12000, 28000, -28000)$q$, '42501')
  and pg_temp.fails_with($q$select jobs.correct_view(pg_temp.key_pro(), pg_temp.job('c2'))$q$, '42501'),
  'Given a tech (no job.change_amount_after_close), when they correct a settled job, then the database refuses'
);

select pg_temp.as_caller(pg_temp.olive());
create temp table other_business as select
  pg_temp.correct('c0', 9000, 3150, 5850, -5850) ->> 'outcome' as answer;
select pg_temp.as_owner();
select is(
  array[(select answer from other_business),
        (select format('%s %s %s', amount_cents, tech_share_cents, business_share_cents) from jobs.jobs where id = pg_temp.job('c0')),
        array_to_string(pg_temp.moves('c0'), ', ')],
  array['not_found', '8000 2800 5200', 'job -5200'],
  'Given another business''s settled job, when the owner corrects it, then the answer is not found and nothing changes'
);

select hasnt_function(
  'ledger', 'job_is_settled', array['uuid'],
  'Given the migrations, when the catalog is read, then ledger.job_is_settled(uuid) does not exist'
);

select * from finish();
rollback;
