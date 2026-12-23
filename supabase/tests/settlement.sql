-- B18 acceptance: weekly settlement, balances since it, locked jobs and read-only settlements.
-- Spec: agent-os/specs/2026-12-14-0700-settlement, 2026-12-23-1433-phone-money-v4 (B381: jobs and settled_at)
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);
-- Signals run at commit (B420); a table with waiting ones can't be altered or truncated below.
set constraints all immediate;

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%); Ann (30%), Dan and
-- Eve (disabled) are its techs, Hal only accepts offers. Bob owns Bob Locks and does his own jobs;
-- Dan is a tech there too. Nia has a verified phone and no business yet.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000042a0', '+15550004210', now()),
  ('00000000-0000-0000-0000-0000000042a1', '+15550004211', now()),
  ('00000000-0000-0000-0000-0000000042a3', '+15550004213', now()),
  ('00000000-0000-0000-0000-0000000042a4', '+15550004214', now()),
  ('00000000-0000-0000-0000-0000000042a5', '+15550004215', now()),
  ('00000000-0000-0000-0000-0000000042a6', '+15550004216', now()),
  ('00000000-0000-0000-0000-0000000042b0', '+15550004220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000042a0', '+15550004210', 'Olive'),
  ('00000000-0000-0000-0000-0000000042a1', '+15550004211', 'Ann'),
  ('00000000-0000-0000-0000-0000000042a3', '+15550004213', 'Dan'),
  ('00000000-0000-0000-0000-0000000042a4', '+15550004214', 'Eve'),
  ('00000000-0000-0000-0000-0000000042a5', '+15550004215', 'Hal'),
  ('00000000-0000-0000-0000-0000000042b0', '+15550004220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000420a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000420b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000042ad', '00000000-0000-0000-0000-00000000420a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000042ae', '00000000-0000-0000-0000-00000000420a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000042af', '00000000-0000-0000-0000-00000000420a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000042bd', '00000000-0000-0000-0000-00000000420b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000042be', '00000000-0000-0000-0000-00000000420b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000420a'::uuid, '00000000-0000-0000-0000-0000000042ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042af', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a0', '00000000-0000-0000-0000-0000000042ad', null),
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a1', '00000000-0000-0000-0000-0000000042ae', 30),
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a3', '00000000-0000-0000-0000-0000000042ae', null),
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a4', '00000000-0000-0000-0000-0000000042ae', null),
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a5', '00000000-0000-0000-0000-0000000042af', null),
  ('00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042b0', '00000000-0000-0000-0000-0000000042bd', null),
  ('00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042a3', '00000000-0000-0000-0000-0000000042be', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000042e1', '00000000-0000-0000-0000-00000000420a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000042e3', '00000000-0000-0000-0000-00000000420b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000042f1', '00000000-0000-0000-0000-00000000420a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000042f3', '00000000-0000-0000-0000-00000000420b', '+15553334444', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000042' || n)::uuid, '00000000-0000-0000-0000-00000000420a',
         '00000000-0000-0000-0000-0000000042f1', '00000000-0000-0000-0000-0000000042e1', '1 Main St',
         '00000000-0000-0000-0000-0000000042a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000042c0', '00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042f3',
   '00000000-0000-0000-0000-0000000042e3', '9 Elm St', '00000000-0000-0000-0000-0000000042b0');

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
  select ('00000000-0000-0000-0000-0000000042' || n)::uuid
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
  select '00000000-0000-0000-0000-00000000420a'::uuid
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
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000042a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c4', 'c5', 'c6', 'c7']) n;
select pg_temp.walk('c3', '00000000-0000-0000-0000-0000000042a3', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c0', '00000000-0000-0000-0000-0000000042b0', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c1'), 'done', pg_temp.money(20000,
  '[{"name": "Cylinder", "quantity": 1, "cost_cents": 3000, "paid_by": "tech"},
    {"name": "Screws", "quantity": 2, "cost_cents": 1000, "paid_by": "business"}]', 'cash', 'tech', 30, 7800, 12200), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c2'), 'done', pg_temp.money(10000, '[]', 'card', 'business', 30, 3000, 7000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c3'), 'done', pg_temp.money(5000, '[]', 'cash', 'tech', 40, 2000, 3000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c4'), 'customer_canceled', null, 'No one home');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c6'), 'done', pg_temp.money(1000, '[]', 'card', 'business', 30, 300, 700), null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000042b0');
select jobs.close_job('00000000-0000-0000-0000-00000000420b', pg_temp.job('c0'), 'done', pg_temp.money(8000, '[]', 'cash', 'tech', 35, 2800, 5200), null);
select pg_temp.as_owner();
update jobs.jobs set deleted_at = now() where id = pg_temp.job('c6');
update identity.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000042a4';

-- Runs as a signed-in user straight on the database, like the app would.
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000042a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000042a3'::uuid $$;
create function pg_temp.settle(tech uuid) returns jsonb language sql as $$
  select ledger.close_settlement(pg_temp.key_pro(), tech)
$$;
create function pg_temp.settled_ids(settlement uuid) returns uuid[] language sql security definer as $$
  select array_agg(se.entry_id order by se.entry_id) from ledger.settlement_entries se where se.settlement_id = settled_ids.settlement
$$;
create function pg_temp.entry_ids(tech uuid) returns uuid[] language sql security definer as $$
  select array_agg(e.id order by e.id) from ledger.entries e where e.business_id = pg_temp.key_pro() and e.tech_id = entry_ids.tech
$$;

-- Ann's unsettled entries: c1 -12200, c2 +3000, c6 +300 (deleted job, still counts) = -8900.

-- The amount the person saw (B441). Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount

create function pg_temp.written(tech uuid) returns text language sql security definer as $$
  select format('%s settlements, %s entries', count(distinct s.id), count(se.entry_id))
    from ledger.settlements s left join ledger.settlement_entries se on se.settlement_id = s.id
   where s.business_id = pg_temp.key_pro() and s.tech_id = written.tech
$$;
create function pg_temp.balance_of(tech uuid) returns text language sql security definer as $$
  select coalesce(sum(e.cents), 0)::text from ledger.entries e
   where e.business_id = pg_temp.key_pro() and e.tech_id = balance_of.tech
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
$$;

-- Closes the week with a seen amount, reads what it did, then undoes it: every case starts the same.
create function pg_temp.try_seen(tech uuid, seen bigint, first text default null) returns text[] language plpgsql as $$
declare
  answer jsonb;
  found text[];
begin
  begin
    if try_seen.first is not null then
      execute try_seen.first;
    end if;
    answer := ledger.close_settlement(pg_temp.key_pro(), try_seen.tech, try_seen.seen);
    found := array[answer ->> 'outcome', answer -> 'settlement' ->> 'amount_cents',
                   pg_temp.written(try_seen.tech), pg_temp.balance_of(try_seen.tech)];
    raise exception 'undo' using errcode = 'JV001';
  exception
    when sqlstate 'JV001' then null;
    when undefined_function then found := array[sqlerrm];
  end;
  return found;
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
select is(
  pg_temp.try_seen(pg_temp.ann(), -8900), array['closed', '-8900', '1 settlements, 3 entries', '0'],
  'Given a tech at -8900, when the week is closed with seen -8900, then it is settled for -8900 and the balance is 0'
);
select is(
  pg_temp.try_seen(pg_temp.ann(), -5400), array['balance_changed', null, '0 settlements, 0 entries', '-8900'],
  'Given a tech at -8900, when the week is closed with seen -5400, then the answer is balance_changed, no settlement or settlement entry is written and the balance stays -8900'
);
select is(
  pg_temp.try_seen(pg_temp.ann(), 8900), array['balance_changed', null, '0 settlements, 0 entries', '-8900'],
  'Given a tech at -8900, when the week is closed with seen 8900 (the other sign), then the answer is balance_changed'
);
select is(
  pg_temp.try_seen(pg_temp.ann(), 0), array['balance_changed', null, '0 settlements, 0 entries', '-8900'],
  'Given a tech at -8900, when the week is closed with seen 0, then the answer is balance_changed'
);
-- Dan's c3 (move -3000) corrected to $0 adds +3000.
select is(
  pg_temp.try_seen(pg_temp.dan(), 0, 'select pg_temp.correct(''c3'', 0, 0, 0, 0)'),
  array['closed', '0', '1 settlements, 2 entries', '0'],
  'Given open lines that add up to 0, when the week is closed with seen 0, then it is settled for 0'
);
select is(
  (select array_agg(pg_temp.try_seen('00000000-0000-0000-0000-0000000042a4', seen)) from unnest(array[0, -8900]::bigint[]) seen),
  array[array['nothing_to_settle', null, '0 settlements, 0 entries', '0'],
        array['nothing_to_settle', null, '0 settlements, 0 entries', '0']],
  'Given a tech with no open lines, when the week is closed with any seen amount, then the answer is nothing_to_settle'
);
select is(
  pg_temp.try_seen(pg_temp.ann(), null), array['closed', '-8900', '1 settlements, 3 entries', '0'],
  'Given no seen amount, when the week is closed, then the live balance is settled as before'
);
select pg_temp.as_caller(pg_temp.ann());
select ok(
  pg_temp.fails_with($q$select ledger.close_settlement(pg_temp.key_pro(), pg_temp.ann(), -8900)$q$, '42501')
  and pg_temp.fails_with($q$select ledger.close_settlement(pg_temp.key_pro(), pg_temp.ann(), -5400)$q$, '42501'),
  'Given a caller without settlement.manage, when the database function is called with a seen amount, then the database refuses before it compares'
);
select pg_temp.as_owner();
select is(
  (select array_agg(format('%s: %s', pg_get_function_identity_arguments(p.oid),
            (select string_agg(r, ', ' order by r)
               from unnest(array['anon', 'authenticated', 'service_role', 'public', 'jovi_api']) r
              where has_function_privilege(r, p.oid, 'EXECUTE'))))
     from pg_proc p where p.proname = 'close_settlement' and p.pronamespace = 'ledger'::regnamespace),
  array['business uuid, tech uuid, seen_cents bigint: jovi_api'],
  'Given ledger.close_settlement with its new argument, when the grants are read, then only jovi_api may run it and the two-argument function is gone'
);

-- Close week

select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
create temp table first_week as select pg_temp.settle(pg_temp.ann()) as answer;
select is(
  array[(select answer ->> 'outcome' from first_week), (select answer -> 'settlement' ->> 'amount_cents' from first_week),
        (select answer -> 'settlement' ->> 'entry_count' from first_week),
        (pg_temp.settled_ids((select (answer -> 'settlement' ->> 'id')::uuid from first_week)) = pg_temp.entry_ids(pg_temp.ann()))::text,
        ledger.balances(pg_temp.key_pro())::text,
        ledger.entries_page(pg_temp.key_pro(), pg_temp.ann(), null, null, 25) ->> 'entries'],
  array['closed', '-8900', '3', 'true',
        jsonb_build_array(
          jsonb_build_object('tech_id', pg_temp.ann(), 'tech_name', 'Ann', 'balance_cents', 0, 'jobs', 0,
                             'settled_at', (select answer -> 'settlement' -> 'closed_at' from first_week)),
          jsonb_build_object('tech_id', pg_temp.dan(), 'tech_name', 'Dan', 'balance_cents', -3000, 'jobs', 1,
                             'settled_at', null))::text,
        '[]'],
  'Given a tech with unsettled entries, when the owner closes their week, then one settlement holds exactly those entries with their sum, the tech''s balance is 0 and their lines are empty; other techs keep theirs'
);

-- c7 Ann: $50 cash at 30% (move -3500), after the week was closed.
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c7'), 'done', pg_temp.money(5000, '[]', 'cash', 'tech', 30, 1500, 3500), null);
select is(
  array[ledger.balances(pg_temp.key_pro()) -> 0 ->> 'balance_cents',
        pg_temp.settle(pg_temp.ann()) -> 'settlement' ->> 'amount_cents',
        pg_temp.settle(pg_temp.ann()) ->> 'outcome'],
  array['-3500', '-3500', 'nothing_to_settle'],
  'Given a closed week, when a new entry comes, then the balance is that entry alone and the next settlement takes only it; then nothing is left to settle'
);
select pg_temp.as_owner();
select is(
  (select count(*) from ledger.settlements where tech_id = pg_temp.ann()), 2::bigint,
  'Given nothing to settle, when the week is closed, then no settlement is written'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
select is(
  array[pg_temp.settle('00000000-0000-0000-0000-0000000042b0') ->> 'outcome',
        ledger.balances(pg_temp.key_pro()) -> 1 ->> 'balance_cents'],
  array['nothing_to_settle', '-3000'],
  'Given another tech''s or another business''s entries, when a week is closed, then they are not taken'
);

select pg_temp.as_caller(pg_temp.ann());
select ok(
  pg_temp.fails_with($q$select pg_temp.settle(pg_temp.dan())$q$, '42501'),
  'Given a caller without settlement.manage, when they close a week, then the database refuses'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
-- B70: c1 ($200 cash to Ann, settled at move -12200) becomes $300: move -19200, correction -7000.
create temp table settled_fix as select
  pg_temp.correct('c1', 30000, 10800, 19200, -19200) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from settled_fix), (select answer ->> 'correction_cents' from settled_fix),
        (select format('%s %s %s', amount_cents, tech_share_cents, business_share_cents) from jobs.jobs where id = pg_temp.job('c1')),
        array_to_string(pg_temp.moves('c1'), ', ')],
  array['corrected', '-7000', '30000 10800 19200', 'job -12200, correction -7000'],
  'Given a job with a settled entry, when the owner corrects its amount, then the job has the new amount and shares and the answer is corrected with the correction cents'
);

-- Read-only

select pg_temp.as_user('00000000-0000-0000-0000-0000000042a0');
create temp table app_writes as select
  pg_temp.fails_with($q$insert into ledger.settlements (business_id, tech_id, amount_cents, entry_count) values (pg_temp.key_pro(), pg_temp.dan(), 1, 1)$q$, '42501') as refused;
select pg_temp.as_owner();
select ok(
  pg_temp.fails_with($q$update ledger.settlements set amount_cents = 0$q$, 'P0001')
  and pg_temp.fails_with($q$delete from ledger.settlements$q$, 'P0001')
  and pg_temp.fails_with($q$truncate ledger.settlements cascade$q$, 'P0001')
  and pg_temp.fails_with($q$update ledger.settlement_entries set entry_id = entry_id$q$, 'P0001')
  and pg_temp.fails_with($q$delete from ledger.settlement_entries$q$, 'P0001')
  and pg_temp.fails_with($q$truncate ledger.settlement_entries$q$, 'P0001')
  and (select refused from app_writes),
  'Given a settlement or a settlement entry, when anyone updates, deletes or truncates it, then the database rejects it; signed-in users can''t write'
);

-- Reading settlements

select pg_temp.as_caller(pg_temp.ann());
create temp table ann_reads as select
  ledger.settlements_page(pg_temp.key_pro(), pg_temp.ann(), null, null, 25) as mine,
  ledger.settlements_page(pg_temp.key_pro(), pg_temp.dan(), null, null, 25) as dans,
  ledger.settlement_view(pg_temp.key_pro(), (select (answer -> 'settlement' ->> 'id')::uuid from first_week)) as opened;
select pg_temp.as_caller(pg_temp.dan());
create temp table dan_reads as select
  ledger.settlement_view(pg_temp.key_pro(), (select (answer -> 'settlement' ->> 'id')::uuid from first_week)) as opened;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
create temp table olive_reads as select
  ledger.settlements_page(pg_temp.key_pro(), pg_temp.ann(), null, null, 1) as first_page,
  pg_temp.fails_with($q$select ledger.settlements_page('00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042b0', null, null, 25)$q$, '42501') as other_business;
select pg_temp.as_user(pg_temp.ann());
create temp table ann_rls as select (select count(*) from ledger.settlements) as settlements, (select count(*) from ledger.settlement_entries) as entries;
select pg_temp.as_user(pg_temp.dan());
create temp table dan_rls as select (select count(*) from ledger.settlements) as settlements, (select count(*) from ledger.settlement_entries) as entries;
select pg_temp.as_owner();
select is(
  array[jsonb_array_length((select mine -> 'settlements' from ann_reads))::text, (select dans ->> 'outcome' from ann_reads),
        (select opened ->> 'outcome' from dan_reads),
        jsonb_array_length((select first_page -> 'settlements' from olive_reads))::text,
        (select other_business::text from olive_reads),
        (select format('%s %s', settlements, entries) from ann_rls), (select format('%s %s', settlements, entries) from dan_rls)],
  array['2', 'not_found', 'not_found', '1', 'true', '2 4', '0 0'],
  'Given settlements, when a tech lists or opens them, then they get only their own; the owner gets any tech''s in the business; nobody gets another business''s'
);
select is(
  (select jsonb_path_query_array(opened, '$.entries[*].cents') from ann_reads),
  (select jsonb_agg(e.cents order by e.created_at desc, e.id desc) from ledger.entries e
     join ledger.settlement_entries se on se.entry_id = e.id
    where se.settlement_id = (select (answer -> 'settlement' ->> 'id')::uuid from first_week)),
  'Given a settlement, when it is opened, then it has its entries, newest first'
);
select is(
  (select opened -> 'settlement' ->> 'amount_cents' from ann_reads), '-8900',
  'Given an old settlement, when it is opened, then it shows the amount it settled'
);

-- Audit and grants

select is(
  array[(select count(*) from audit.log where table_name = 'ledger.settlements' and before is null),
        (select count(*) from audit.log where table_name = 'ledger.settlement_entries' and before is null)],
  array[2::bigint, 4],
  'Given settlements, when the audit log is read, then it has each settlement and its entries'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['ledger.close_settlement(uuid,uuid,bigint)', 'ledger.settlements_page(uuid,uuid,timestamptz,uuid,integer)',
                       'ledger.settlement_view(uuid,uuid)', 'ledger.lock_tech_week(uuid,uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f not like '%lock%')),
  '{}'::text[],
  'Given the new functions, when their grants are checked, then only the API role runs the API''s ones'
);

select * from finish();
rollback;
