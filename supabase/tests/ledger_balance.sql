-- B17 acceptance: balances, ledger lines, the owner's amount correction and the closed-money lock.
-- B89: each balance row names its tech.
-- B381: each row has its jobs and last settle-up (balance_jobs.sql has the rules).
-- Spec: agent-os/specs/2026-12-14-0600-ledger-balance, 2026-12-15-0630-owner-balances
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%); Ann (30%), Dan and
-- Eve (disabled) are its techs, Hal only accepts offers. Bob owns Bob Locks and does his own jobs;
-- Dan is a tech there too. Nia has a verified phone and no business yet.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000041a0', '+15550004110', now()),
  ('00000000-0000-0000-0000-0000000041a1', '+15550004111', now()),
  ('00000000-0000-0000-0000-0000000041a3', '+15550004113', now()),
  ('00000000-0000-0000-0000-0000000041a4', '+15550004114', now()),
  ('00000000-0000-0000-0000-0000000041a5', '+15550004115', now()),
  ('00000000-0000-0000-0000-0000000041a6', '+15550004116', now()),
  ('00000000-0000-0000-0000-0000000041b0', '+15550004120', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000041a0', '+15550004110', 'Olive'),
  ('00000000-0000-0000-0000-0000000041a1', '+15550004111', 'Ann'),
  ('00000000-0000-0000-0000-0000000041a3', '+15550004113', 'Dan'),
  ('00000000-0000-0000-0000-0000000041a4', '+15550004114', 'Eve'),
  ('00000000-0000-0000-0000-0000000041a5', '+15550004115', 'Hal'),
  ('00000000-0000-0000-0000-0000000041b0', '+15550004120', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000410a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000410b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000041ad', '00000000-0000-0000-0000-00000000410a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000041ae', '00000000-0000-0000-0000-00000000410a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000041af', '00000000-0000-0000-0000-00000000410a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000041bd', '00000000-0000-0000-0000-00000000410b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000041be', '00000000-0000-0000-0000-00000000410b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000410a'::uuid, '00000000-0000-0000-0000-0000000041ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041af', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041a0', '00000000-0000-0000-0000-0000000041ad', null),
  ('00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041a1', '00000000-0000-0000-0000-0000000041ae', 30),
  ('00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041a3', '00000000-0000-0000-0000-0000000041ae', null),
  ('00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041a4', '00000000-0000-0000-0000-0000000041ae', null),
  ('00000000-0000-0000-0000-00000000410a', '00000000-0000-0000-0000-0000000041a5', '00000000-0000-0000-0000-0000000041af', null),
  ('00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041b0', '00000000-0000-0000-0000-0000000041bd', null),
  ('00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041a3', '00000000-0000-0000-0000-0000000041be', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000041e1', '00000000-0000-0000-0000-00000000410a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000041e3', '00000000-0000-0000-0000-00000000410b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000041f1', '00000000-0000-0000-0000-00000000410a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000041f3', '00000000-0000-0000-0000-00000000410b', '+15553334444', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000041' || n)::uuid, '00000000-0000-0000-0000-00000000410a',
         '00000000-0000-0000-0000-0000000041f1', '00000000-0000-0000-0000-0000000041e1', '1 Main St',
         '00000000-0000-0000-0000-0000000041a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000041c0', '00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041f3',
   '00000000-0000-0000-0000-0000000041e3', '9 Elm St', '00000000-0000-0000-0000-0000000041b0');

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
  select ('00000000-0000-0000-0000-0000000041' || n)::uuid
$$;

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

create function pg_temp.key_pro() returns uuid language sql as $$
  select '00000000-0000-0000-0000-00000000410a'::uuid
$$;

-- A correction of a Key Pro job as the current caller.
create function pg_temp.correct(n text, amount bigint, tech_share bigint, business_share bigint,
                                move bigint) returns jsonb language sql as $$
  select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job(n),
    jsonb_build_object('amount_cents', amount, 'tech_share_cents', tech_share,
                       'business_share_cents', business_share, 'balance_change_cents', move,
                       'reason', 'Price fixed'))
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.moves(n text) returns text[] language sql security definer as $$
  select coalesce(array_agg(format('%s %s', e.kind, e.cents) order by e.kind desc), '{}')
    from ledger.entries e where e.job_id = pg_temp.job(n)
$$;

create function pg_temp.lines_of(tech uuid) returns jsonb language sql security definer as $$
  select jsonb_agg(e.cents order by e.created_at desc, e.id desc) from ledger.entries e
   where e.business_id = pg_temp.key_pro() and e.tech_id = lines_of.tech
$$;

-- c1 Ann: $200 cash to Ann, $30 parts of hers and $10 of the business (move -12200).
-- c2 Ann: $100 card to the business (move +3000). c3 Dan: $50 cash, 40% (move -3000).
-- c4 Ann canceled, c5 Ann arrived, c6 Ann done then deleted. Bob closes c0 himself.
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000041a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c4', 'c5', 'c6']) n;
select pg_temp.walk('c3', '00000000-0000-0000-0000-0000000041a3', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c0', '00000000-0000-0000-0000-0000000041b0', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c1'), 'done', pg_temp.money(20000,
  '[{"name": "Cylinder", "quantity": 1, "cost_cents": 3000, "paid_by": "tech"},
    {"name": "Screws", "quantity": 2, "cost_cents": 1000, "paid_by": "business"}]', 'cash', 'tech', 30, 7800, 12200), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c2'), 'done', pg_temp.money(10000, '[]', 'card', 'business', 30, 3000, 7000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c3'), 'done', pg_temp.money(5000, '[]', 'cash', 'tech', 40, 2000, 3000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c4'), 'customer_canceled', null, 'No one home');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c6'), 'done', pg_temp.money(1000, '[]', 'card', 'business', 30, 300, 700), null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041b0');
select jobs.close_job('00000000-0000-0000-0000-00000000410b', pg_temp.job('c0'), 'done', pg_temp.money(8000, '[]', 'cash', 'tech', 35, 2800, 5200), null);
select pg_temp.as_owner();
update jobs.jobs set deleted_at = now() where id = pg_temp.job('c6');
update identity.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000041a4';

-- Balances

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select is(
  ledger.balances(pg_temp.key_pro()),
  '[{"tech_id": "00000000-0000-0000-0000-0000000041a1", "tech_name": "Ann", "balance_cents": -8900, "jobs": 3, "settled_at": null},
    {"tech_id": "00000000-0000-0000-0000-0000000041a3", "tech_name": "Dan", "balance_cents": -3000, "jobs": 1, "settled_at": null}]'::jsonb,
  'Given the owner, when they read balances, then they get one row per tech with entries in their business, the sum of their entries, and nothing from another business'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
select is(
  ledger.balances(pg_temp.key_pro()),
  '[{"tech_id": "00000000-0000-0000-0000-0000000041a1", "tech_name": "Ann", "balance_cents": -8900, "jobs": 3, "settled_at": null}]'::jsonb,
  'Given a tech, when they read balances, then they get only their own row, the same number the owner sees'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a3');
select is(
  ledger.balances('00000000-0000-0000-0000-00000000410b'),
  '[{"tech_id": "00000000-0000-0000-0000-0000000041a3", "tech_name": "Dan", "balance_cents": 0, "jobs": 0, "settled_at": null}]'::jsonb,
  'Given a tech with no entries in a business, when they read balances there, then their balance is 0'
);

-- Names on balances (B89)

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select is(
  (select jsonb_agg(jsonb_build_array(r ->> 'tech_id', r ->> 'tech_name') order by r ->> 'tech_id')
     from jsonb_array_elements(ledger.balances(pg_temp.key_pro())) r),
  '[["00000000-0000-0000-0000-0000000041a1", "Ann"], ["00000000-0000-0000-0000-0000000041a3", "Dan"]]'::jsonb,
  'Given techs with entries, when the owner reads balances, then each row has the tech''s name as the business sees it'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
select is(
  ledger.balances(pg_temp.key_pro()),
  '[{"tech_id": "00000000-0000-0000-0000-0000000041a1", "tech_name": "Ann", "balance_cents": -8900, "jobs": 3, "settled_at": null}]'::jsonb,
  'Given a tech, when they read balances, then they get only their own row, with their name'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a5');
create temp table refusals as select
  pg_temp.fails_with($q$select ledger.balances(pg_temp.key_pro())$q$, '42501') as hal_balances,
  pg_temp.fails_with($q$select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a5', null, null, 25)$q$, '42501') as hal_lines;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a4');
insert into refusals select
  pg_temp.fails_with($q$select ledger.balances(pg_temp.key_pro())$q$, '42501'),
  pg_temp.fails_with($q$select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a4', null, null, 25)$q$, '42501');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
insert into refusals select
  pg_temp.fails_with($q$select ledger.balances('00000000-0000-0000-0000-00000000410b')$q$, '42501'),
  pg_temp.fails_with($q$select ledger.entries_page('00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041a1', null, null, 25)$q$, '42501');
select pg_temp.as_owner();
select ok(
  (select bool_and(hal_balances and hal_lines) from refusals) and (select count(*) = 3 from refusals),
  'Given a caller without balance.view_own, a disabled tech, or a business they are not in, when they read balances or lines, then the database refuses'
);

-- The error text, or null when the statement runs.
create function pg_temp.error_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate || ' ' || sqlerrm;
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041b0');
create temp table bob_reads as
  select pg_temp.error_of($q$select ledger.balances(pg_temp.key_pro())$q$) as answer;
select pg_temp.as_owner();
select ok(
  (select answer like '42501 %' and answer not like '%Ann%' and answer not like '%Dan%' from bob_reads),
  'Given the owner of business B, when they read business A''s balances, then the database refuses with 42501 and no tech name'
);

-- Lines

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
create temp table ann_lines as
  select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a1', null, null, 25) as page;
select is(
  (select jsonb_path_query_array(page, '$.entries[*].cents') from ann_lines),
  pg_temp.lines_of('00000000-0000-0000-0000-0000000041a1'),
  'Given a tech, when they read their lines, then they get all of them, newest first'
);
create temp table ann_pages as
  select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a1', null, null, 1) -> 'entries' -> 0 as first;
insert into ann_pages
  select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a1',
                             (first ->> 'created_at')::timestamptz, (first ->> 'id')::uuid, 1) -> 'entries' -> 0
    from ann_pages;
select is(
  (select jsonb_agg(first -> 'id') from ann_pages),
  (select jsonb_path_query_array(page, '$.entries[0 to 1].id') from ann_lines),
  'Given a page of one line, when the next page is read from its last line, then it is the next line'
);
select is(
  array[ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a3', null, null, 25) ->> 'outcome',
        (select page -> 'entries' -> 0 ->> 'kind' from ann_lines)],
  array['not_found', 'job'],
  'Given a tech, when they read another tech''s lines, then the answer is not found'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select is(
  jsonb_path_query_array(ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a3', null, null, 25), '$.entries[*].cents'),
  '[-3000]'::jsonb,
  'Given the owner, when they read a tech''s lines in their business, then they get them'
);

-- Correction

select is(
  jobs.correct_view(pg_temp.key_pro(), pg_temp.job('c1')),
  '{"outcome": "ready", "tech_percent": 30, "paid_to": "tech", "tax_basis_points": null, "tech_shares_tax": false,
    "parts": [{"cost_cents": 3000, "paid_by": "tech"}, {"cost_cents": 1000, "paid_by": "business"}]}'::jsonb,
  'Given the owner and a done job, when it is read for a correction, then the answer has the saved percent, payer and parts'
);

-- $100 card job becomes $200: tech share 6000, so the move goes from +3000 to +6000.
create temp table corrected as select pg_temp.correct('c2', 20000, 6000, 14000, 6000) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from corrected), (select answer ->> 'correction_cents' from corrected),
        (select answer -> 'close' -> 'money' ->> 'balance_change_cents' from corrected),
        (select format('%s %s %s', amount_cents, tech_share_cents, business_share_cents) from jobs.jobs where id = pg_temp.job('c2')),
        array_to_string(pg_temp.moves('c2'), ', ')],
  array['corrected', '3000', '6000', '20000 6000 14000', 'job 3000, correction 3000'],
  'Given the owner and a done job, when they correct its amount, then the job has the new amount and shares and one correction entry holds the new move minus the old'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select is(
  ledger.balances(pg_temp.key_pro()) -> 0 -> 'balance_cents', '-5900'::jsonb,
  'Given a correction, when the balance is read, then it moved by the correction'
);

select is(
  array[pg_temp.correct('c2', 20000, 6000, 14000, 6000) ->> 'correction_cents', cardinality(pg_temp.moves('c2'))::text],
  array['0', '2'],
  'Given a correction with the same amount, when it is saved, then no entry is written and the answer is 0'
);

select ok(
  pg_temp.fails_with($q$select pg_temp.correct('c1', 30000, 1000, 1000, -1000)$q$, '23514')
  and pg_temp.fails_with($q$select pg_temp.correct('c1', 30000, 10800, 19200, 10800)$q$, '22023'),
  'Given a correction whose shares don''t add up or whose move doesn''t match the payer, when it is saved, then the database rejects it'
);

select is(
  array[pg_temp.correct('c4', 100, 30, 70, 30) ->> 'outcome', pg_temp.correct('c5', 100, 30, 70, 30) ->> 'outcome',
        pg_temp.correct('c6', 100, 30, 70, 30) ->> 'outcome', pg_temp.correct('c0', 100, 35, 65, -65) ->> 'outcome',
        jobs.correct_view(pg_temp.key_pro(), pg_temp.job('c5')) ->> 'outcome'],
  array['illegal', 'illegal', 'not_found', 'not_found', 'illegal'],
  'Given a canceled or arrived job, a deleted job, or a job of another business, when it is corrected, then the answer is illegal or not found'
);
select pg_temp.as_owner();
select is(
  (select array_agg(format('%s %s', status, coalesce(amount_cents::text, '-')) order by id) from jobs.jobs
    where id in (pg_temp.job('c4'), pg_temp.job('c5'), pg_temp.job('c6'), pg_temp.job('c0'))),
  array['done 8000', 'canceled -', 'arrived -', 'done 1000'],
  'Given a correction that is refused, when the jobs are read, then nothing changed'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
select ok(
  pg_temp.fails_with($q$select pg_temp.correct('c1', 100, 30, 70, -70)$q$, '42501')
  and pg_temp.fails_with($q$select jobs.correct_view(pg_temp.key_pro(), pg_temp.job('c1'))$q$, '42501'),
  'Given a tech, when they correct an amount, then the database refuses'
);

-- The lock

select pg_temp.as_owner();
select ok(
  pg_temp.fails_with($q$update jobs.jobs set amount_cents = 20001, tech_share_cents = 7801 where id = pg_temp.job('c1')$q$, '55000')
  and pg_temp.fails_with($q$update jobs.jobs set closed_by = '00000000-0000-0000-0000-0000000041a1' where id = pg_temp.job('c1')$q$, '55000')
  and pg_temp.fails_with($q$update jobs.jobs set paid_to = 'business' where id = pg_temp.job('c1')$q$, '55000')
  and pg_temp.fails_with($q$update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000041a3' where id = pg_temp.job('c1')$q$, '55000')
  and pg_temp.fails_with($q$update jobs.jobs set cancel_reason = 'Other' where id = pg_temp.job('c4')$q$, '55000')
  and pg_temp.fails_with($q$update jobs.jobs set closed_at = now() - interval '1 day' where id = pg_temp.job('c1')$q$, '55000')
  and pg_temp.fails_with($q$update jobs.job_parts set quantity = 3 where job_id = pg_temp.job('c1')$q$, '55000')
  and pg_temp.fails_with($q$delete from jobs.job_parts where job_id = pg_temp.job('c1')$q$, '55000'),
  'Given a closed job, when anyone changes its money, tech, closer, close time or reason outside a correction, or updates or deletes a part line, then the database rejects it'
);
set local role service_role;
select set_config('jobs.correcting', 'on', true);
select ok(
  pg_temp.fails_with($q$update jobs.jobs set amount_cents = 20001, tech_share_cents = 7801 where id = pg_temp.job('c1')$q$, '55000'),
  'Given service_role with the correction flag set by hand, when it changes a closed job''s amount, then the database rejects it'
);
select set_config('jobs.correcting', '', true);
select pg_temp.as_owner();
update jobs.jobs set notes = 'Gate code 12' where id = pg_temp.job('c1');
select is(
  (select notes from jobs.jobs where id = pg_temp.job('c1')), 'Gate code 12',
  'Given a closed job, when a field outside its money changes, then it is saved'
);

-- Audit

select is(
  array[(select format('%s %s>%s', array_to_string(changed_columns, ','), before ->> 'amount_cents', after ->> 'amount_cents')
           from audit.log where table_name = 'jobs.jobs' and row_id = pg_temp.job('c2')
            and 'amount_cents' = any (changed_columns) and before ->> 'amount_cents' is not null),
        (select format('%s %s', after ->> 'kind', after ->> 'cents') from audit.log
          where table_name = 'ledger.entries' and after ->> 'kind' = 'correction')],
  array['amount_cents,business_share_cents,tech_share_cents 10000>20000', 'correction 3000'],
  'Given a correction, when the audit log is read, then it has the job''s amount before and after and the new entry'
);

-- Grants and roles

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['ledger.balances(uuid)', 'ledger.entries_page(uuid,uuid,timestamptz,uuid,integer)',
                       'jobs.correct_view(uuid,uuid)', 'jobs.correct_amount(uuid,uuid,jsonb)',
                       'jobs.correct_check(uuid,uuid)', 'ledger.record_job_correction(uuid,uuid,uuid,bigint,text)',
                       'ledger.job_move_cents(uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f not like '%correct_check%' and f not like 'ledger.record%'
              and f not like 'ledger.job_move%')),
  '{}'::text[],
  'Given the new functions, when their grants are checked, then only the API role runs the API''s ones and nobody runs the ledger door directly'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a6');
select identity.create_business('00000000-0000-0000-0000-00000000410c', 'Nia Keys', 'America/New_York', 35::smallint);
select pg_temp.as_owner();
select is(
  (select array_agg(r.key order by r.key) from identity.role_permissions rp
     join identity.roles r on r.id = rp.role_id
    where rp.business_id = '00000000-0000-0000-0000-00000000410c' and rp.permission_key = 'balance.view_own'),
  array['owner', 'technician'],
  'Given a new business, when its roles are read, then owner and technician roles hold balance.view_own'
);

-- A deleted person keeps their balance row, without a name (B89)

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
create temp table dan_before as
  select r from jsonb_array_elements(ledger.balances(pg_temp.key_pro())) r
   where r ->> 'tech_id' = '00000000-0000-0000-0000-0000000041a3';
select pg_temp.as_owner();
update identity.users set deleted_at = now() where id = '00000000-0000-0000-0000-0000000041a3';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select is(
  (select r from jsonb_array_elements(ledger.balances(pg_temp.key_pro())) r
    where r ->> 'tech_id' = '00000000-0000-0000-0000-0000000041a3'),
  (select r || '{"tech_name": null}'::jsonb from dan_before),
  'Given a tech whose person was deleted, when the owner reads balances, then that row''s name is null and the balance is unchanged'
);
select pg_temp.as_owner();

select * from finish();
rollback;
