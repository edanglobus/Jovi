-- B69 acceptance: a tech asks the owner to fix a done job's amount. The ask changes no money; it
-- is answered when the owner corrects that job after it.
-- Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%); Ann (30%) is its
-- tech, so is Dan. Eve dispatches at Key Pro and can't see balances. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000b69a0', '+15550006910', now()),
  ('00000000-0000-0000-0000-0000000b69a1', '+15550006911', now()),
  ('00000000-0000-0000-0000-0000000b69b0', '+15550006920', now()),
  ('00000000-0000-0000-0000-0000000b69a3', '+15550006913', now()),
  ('00000000-0000-0000-0000-0000000b69a4', '+15550006914', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000b69a0', '+15550006910', 'Olive'),
  ('00000000-0000-0000-0000-0000000b69a1', '+15550006911', 'Ann'),
  ('00000000-0000-0000-0000-0000000b69b0', '+15550006920', 'Bob'),
  ('00000000-0000-0000-0000-0000000b69a3', '+15550006913', 'Dan'),
  ('00000000-0000-0000-0000-0000000b69a4', '+15550006914', 'Eve');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-0000000b690a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-0000000b690b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000b69ad', '00000000-0000-0000-0000-0000000b690a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000b69ae', '00000000-0000-0000-0000-0000000b690a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000b69af', '00000000-0000-0000-0000-0000000b690a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000000b69bd', '00000000-0000-0000-0000-0000000b690b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-0000000b690a'::uuid, '00000000-0000-0000-0000-0000000b69ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000000b690b', '00000000-0000-0000-0000-0000000b69bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-0000000b690a', '00000000-0000-0000-0000-0000000b69ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-0000000b690a', '00000000-0000-0000-0000-0000000b69af', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-0000000b690a', '00000000-0000-0000-0000-0000000b69a0', '00000000-0000-0000-0000-0000000b69ad', null),
  ('00000000-0000-0000-0000-0000000b690a', '00000000-0000-0000-0000-0000000b69a1', '00000000-0000-0000-0000-0000000b69ae', 30),
  ('00000000-0000-0000-0000-0000000b690a', '00000000-0000-0000-0000-0000000b69a3', '00000000-0000-0000-0000-0000000b69ae', 30),
  ('00000000-0000-0000-0000-0000000b690a', '00000000-0000-0000-0000-0000000b69a4', '00000000-0000-0000-0000-0000000b69af', null),
  ('00000000-0000-0000-0000-0000000b690b', '00000000-0000-0000-0000-0000000b69b0', '00000000-0000-0000-0000-0000000b69bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000b69e1', '00000000-0000-0000-0000-0000000b690a', 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000b69f1', '00000000-0000-0000-0000-0000000b690a', '+15551116900', 'Carla', '1 Main St', 7);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000b69' || n)::uuid, '00000000-0000-0000-0000-0000000b690a',
         '00000000-0000-0000-0000-0000000b69f1', '00000000-0000-0000-0000-0000000b69e1', '1 Main St',
         '00000000-0000-0000-0000-0000000b69a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) n;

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

-- The SQLSTATE the statement fails with, or 'ok'.
create function pg_temp.state_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000b69' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b690a'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b69a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b69a1'::uuid $$;
create function pg_temp.dan() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b69a3'::uuid $$;
create function pg_temp.eve() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b69a4'::uuid $$;
create function pg_temp.bob() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b69b0'::uuid $$;
create function pg_temp.bob_locks() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000b690b'::uuid $$;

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

-- Money as the API sends it on close: card to the business, no parts.
create function pg_temp.card(amount bigint, tech_share bigint) returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', amount, 'parts', '[]'::jsonb, 'payment_method', 'card', 'paid_to', 'business',
    'tech_percent', 30, 'tech_share_cents', tech_share, 'business_share_cents', amount - tech_share,
    'balance_change_cents', tech_share)
$$;

-- The owner's correction of a card job at 30%.
create function pg_temp.correct(n text, amount bigint) returns jsonb language sql as $$
  select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job(n),
    jsonb_build_object('amount_cents', amount, 'tech_share_cents', amount * 30 / 100,
                       'business_share_cents', amount - amount * 30 / 100,
                       'balance_change_cents', amount * 30 / 100,
                       'reason', 'Price fixed'))
$$;

create function pg_temp.ask(n text, reason text, note text) returns jsonb language sql as $$
  select ledger.ask_fix(pg_temp.key_pro(), pg_temp.job(n), reason, note)
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.asks(n text) returns text[] language sql security definer as $$
  select coalesce(array_agg(format('%s %s %s %s %s', (f.business_id = pg_temp.key_pro())::text,
                                   (f.tech_id = pg_temp.ann())::text, f.reason, coalesce(f.note, '-'),
                                   case when f.answered_at is null then 'open' else 'answered' end)
                            order by f.answered_at nulls first, f.id), '{}')
    from ledger.fix_requests f where f.job_id = pg_temp.job(n)
$$;
create function pg_temp.open_asks(n text) returns bigint language sql security definer as $$
  select count(*) from ledger.fix_requests f where f.job_id = pg_temp.job(n) and f.answered_at is null
$$;
-- The job's money, its ledger moves and the audit log size, for "nothing changed" checks. The
-- ask's own audit row (every business table is audited) is not a money change, so it is left out,
-- and so are the fix_requested notices the ask writes (B197).
create function pg_temp.money_state(n text) returns jsonb language sql security definer as $$
  select jsonb_build_object(
    'job', (select format('%s %s %s %s', j.status, j.amount_cents, j.tech_share_cents, j.business_share_cents)
              from jobs.jobs j where j.id = pg_temp.job(n)),
    'moves', (select coalesce(array_agg(format('%s %s', e.kind, e.cents) order by e.id), '{}')
                from ledger.entries e where e.job_id = pg_temp.job(n)),
    'audit_rows', (select count(*) from audit.log where table_name not in ('ledger.fix_requests', 'messaging.notifications')))
$$;
create function pg_temp.newest_correction(n text) returns uuid language sql security definer as $$
  select e.id from ledger.entries e where e.job_id = pg_temp.job(n) and e.kind = 'correction'
   order by e.created_at desc, e.id desc limit 1
$$;

-- Ann's jobs, all at 30%, card to the business:
-- c1 $100 done (move +3000). c2 $100 done. c3 accepted. c4 arrived. c5 customer canceled.
-- c6 $50 done and settled in a closed week (B70). Dan's c8 $80 done.
select pg_temp.walk(n, pg_temp.ann(), array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c4', 'c5', 'c6']) n;
select pg_temp.walk('c3', pg_temp.ann(), array['accepted']);
select pg_temp.as_caller(pg_temp.ann());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c1'), 'done', pg_temp.card(10000, 3000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c2'), 'done', pg_temp.card(10000, 3000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c6'), 'done', pg_temp.card(5000, 1500), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c5'), 'customer_canceled', null, 'No one home');
select pg_temp.as_owner();
select pg_temp.walk('c8', pg_temp.dan(), array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller(pg_temp.dan());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c8'), 'done', pg_temp.card(8000, 2400), null);
select pg_temp.as_caller(pg_temp.olive());
select ledger.close_settlement(pg_temp.key_pro(), pg_temp.ann());

-- Asking

select pg_temp.as_owner();
create temp table c1_before as select pg_temp.money_state('c1') as state;
select pg_temp.as_caller(pg_temp.ann());
create temp table c1_ask as select pg_temp.ask('c1', 'wrong_price', 'Customer paid $120') as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from c1_ask),
        array_to_string(pg_temp.asks('c1'), ', '),
        ((select state from c1_before) = pg_temp.money_state('c1'))::text],
  array['asked', 'true true wrong_price Customer paid $120 open', 'true'],
  'Given a tech''s done job, when the tech asks for a fix with a reason and a note, then one open `ledger.fix_requests` row holds the business, job, tech, reason and note, and no ledger entry, job amount or money audit row changes'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table c1_again as select pg_temp.ask('c1', 'parts_missing', null) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from c1_again), pg_temp.open_asks('c1')::text],
  array['fix_already_asked', '1'],
  'Given a tech with an open ask on a job, when they ask again for the same job, then the database refuses (`fix_already_asked`) and still one open ask exists'
);

-- Answering: c1 corrected to $200 (move +6000, correction +3000)

select pg_temp.as_caller(pg_temp.olive());
create temp table c1_fix as select pg_temp.correct('c1', 20000) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'correction_cents' from c1_fix),
        (select count(*) from ledger.fix_requests f
          where f.job_id = pg_temp.job('c1') and f.answered_at is not null
            and f.answered_entry_id = pg_temp.newest_correction('c1'))::text,
        pg_temp.open_asks('c1')::text],
  array['3000', '1', '0'],
  'Given an open ask, when the owner corrects the job to a new amount, then the ask is answered: `answered_at` and `answered_entry_id` point to the new correction entry'
);

select pg_temp.as_caller(pg_temp.ann());
select pg_temp.ask('c2', 'not_my_job', null);
select pg_temp.as_caller(pg_temp.olive());
create temp table c2_same as select pg_temp.correct('c2', 10000) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'correction_cents' from c2_same), pg_temp.open_asks('c2')::text,
        (select count(*) from ledger.fix_requests f
          where f.job_id = pg_temp.job('c2') and f.answered_entry_id is not null)::text],
  array['0', '1', '0'],
  'Given an open ask, when the owner corrects the job to the same amount (no entry written), then the ask stays open'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table c1_after as select pg_temp.ask('c1', 'parts_missing', null) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from c1_after), array_to_string(pg_temp.asks('c1'), ', ')],
  array['asked', 'true true parts_missing - open, true true wrong_price Customer paid $120 answered'],
  'Given an answered ask, when the tech asks again for the same job, then a new open ask is written'
);

-- Jobs that can and can't be asked about

select pg_temp.as_caller(pg_temp.ann());
create temp table not_done as select
  pg_temp.ask('c3', 'wrong_price', null) ->> 'outcome' as accepted,
  pg_temp.ask('c4', 'wrong_price', null) ->> 'outcome' as arrived,
  pg_temp.ask('c5', 'wrong_price', null) ->> 'outcome' as canceled;
select pg_temp.as_owner();
select is(
  array[(select accepted from not_done), (select arrived from not_done), (select canceled from not_done),
        (pg_temp.open_asks('c3') + pg_temp.open_asks('c4') + pg_temp.open_asks('c5'))::text],
  array['illegal', 'illegal', 'illegal', '0'],
  'Given a job not done (accepted, arrived or canceled), when its tech asks for a fix, then the database refuses (`illegal_status_change`)'
);

select pg_temp.as_caller(pg_temp.ann());
create temp table c6_ask as select pg_temp.ask('c6', 'wrong_price', 'Was $60') as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from c6_ask), array_to_string(pg_temp.asks('c6'), ', ')],
  array['asked', 'true true wrong_price Was $60 open'],
  'Given a settled job of the tech (B70), when the tech asks for a fix, then the ask is written like for an open-week job'
);

select is(
  array[pg_temp.state_of($q$insert into ledger.fix_requests (business_id, job_id, tech_id, reason)
          values (pg_temp.key_pro(), pg_temp.job('c2'), pg_temp.ann(), 'too_slow')$q$),
        pg_temp.state_of(format($q$insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note)
          values (pg_temp.key_pro(), pg_temp.job('c4'), pg_temp.ann(), 'wrong_price', %L)$q$, repeat('x', 501))),
        pg_temp.state_of(format($q$insert into ledger.fix_requests (business_id, job_id, tech_id, reason, note)
          values (pg_temp.key_pro(), pg_temp.job('c3'), pg_temp.ann(), 'wrong_price', %L)$q$, repeat('x', 500)))],
  array['23514', '23514', 'ok'],
  'Given a reason outside the three, or a note over 500 characters, when it is written, then the database refuses'
);
-- The 500-character row above was only a length check: c3 is not done, so it leaves no ask.
delete from ledger.fix_requests where job_id = pg_temp.job('c3');

-- Reading the line: c1 closed at $100 (+3000), corrected to $200 (+3000), with Ann's open ask.

select pg_temp.as_caller(pg_temp.ann());
create temp table c1_line as select ledger.job_line(pg_temp.key_pro(), pg_temp.job('c1')) as answer;
select pg_temp.as_owner();
select is(
  array[(select answer ->> 'outcome' from c1_line),
        (select (answer -> 'line' ->> 'job_number') = (select number::text from jobs.jobs where id = pg_temp.job('c1')) from c1_line)::text,
        (select answer -> 'line' ->> 'job_type_name' from c1_line),
        (select answer -> 'line' ->> 'amount_cents' from c1_line),
        (select answer -> 'line' ->> 'tech_percent' from c1_line),
        (select answer -> 'line' ->> 'line_cents' from c1_line),
        (select answer -> 'line' ->> 'owner_name' from c1_line),
        (select answer -> 'line' -> 'open_fix_request' ->> 'reason' from c1_line),
        (select (answer -> 'line' -> 'open_fix_request' ->> 'answered_at') is null from c1_line)::text],
  array['ok', 'true', 'Car lockout', '20000', '30', '6000', 'Olive', 'parts_missing', 'true'],
  'Given a done job with a close and a correction, when `ledger.job_line` is read by its tech, then it answers the job number, type name, last amount, percent, the sum of the tech''s moves, the owner''s name and the open ask'
);

-- Who may ask: only the job's own tech, only in the job's business, only with balance.view_own.

select pg_temp.as_caller(pg_temp.ann());
create temp table ann_on_c8 as select
  ledger.job_line(pg_temp.key_pro(), pg_temp.job('c8')) ->> 'outcome' as line,
  pg_temp.ask('c8', 'wrong_price', 'Not Dan''s price') ->> 'outcome' as ask;
select pg_temp.as_owner();
select is(
  array[(select line from ann_on_c8), (select ask from ann_on_c8),
        (select count(*) from ledger.fix_requests where job_id = pg_temp.job('c8'))::text],
  array['not_found', 'not_found', '0'],
  'Given another tech''s done job, when a tech reads its line or asks for a fix, then the database answers `not_found` and writes no ask'
);

create temp table c1_asks_before as select count(*) as n from ledger.fix_requests where job_id = pg_temp.job('c1');
select pg_temp.as_caller(pg_temp.bob());
create temp table bob_on_c1 as select
  ledger.job_line(pg_temp.bob_locks(), pg_temp.job('c1')) ->> 'outcome' as line,
  ledger.ask_fix(pg_temp.bob_locks(), pg_temp.job('c1'), 'wrong_price', null) ->> 'outcome' as ask;
select pg_temp.as_owner();
select is(
  array[(select line from bob_on_c1), (select ask from bob_on_c1),
        ((select count(*) from ledger.fix_requests where job_id = pg_temp.job('c1'))
          - (select n from c1_asks_before))::text,
        (select count(*) from ledger.fix_requests where tech_id = pg_temp.bob())::text],
  array['not_found', 'not_found', '0', '0'],
  'Given a job of business A, when a user of business B reads its line or asks for a fix in their own business, then the database answers `not_found` and writes no ask'
);

select pg_temp.as_caller(pg_temp.eve());
create temp table eve_states as select
  pg_temp.state_of($q$select ledger.job_line(pg_temp.key_pro(), pg_temp.job('c1'))$q$) as line,
  pg_temp.state_of($q$select ledger.ask_fix(pg_temp.key_pro(), pg_temp.job('c1'), 'wrong_price', null)$q$) as ask,
  pg_temp.state_of($q$select ledger.fix_requests_page(pg_temp.key_pro(), 'all', null, null, 25)$q$) as page;
select pg_temp.as_owner();
select is(
  array[(select line from eve_states), (select ask from eve_states), (select page from eve_states)],
  array['42501', '42501', '42501'],
  'Given a caller without `balance.view_own`, when they call `ledger.job_line`, `ledger.ask_fix` or `ledger.fix_requests_page`, then the database refuses (SQLSTATE 42501)'
);

-- Listing: Dan's ask on c7 is the newest (written by the database owner a minute later).

select pg_temp.as_owner();
update jobs.jobs set tech_id = pg_temp.dan() where id = pg_temp.job('c7');
insert into ledger.fix_requests (business_id, job_id, tech_id, reason, created_at)
  values (pg_temp.key_pro(), pg_temp.job('c7'), pg_temp.dan(), 'not_my_job', now() + interval '1 minute');
select pg_temp.as_caller(pg_temp.olive());
create temp table owner_pages as select
  ledger.fix_requests_page(pg_temp.key_pro(), 'open', null, null, 25) as open,
  ledger.fix_requests_page(pg_temp.key_pro(), 'all', null, null, 25) as all_asks;
select pg_temp.as_caller(pg_temp.ann());
create temp table ann_pages as select
  ledger.fix_requests_page(pg_temp.key_pro(), 'open', null, null, 25) as open,
  ledger.fix_requests_page(pg_temp.key_pro(), 'all', null, null, 25) as all_asks;
select pg_temp.as_owner();
select is(
  array[(select open ->> 'outcome' from owner_pages),
        (select jsonb_array_length(open -> 'fix_requests') from owner_pages)::text,
        (select open -> 'fix_requests' -> 0 ->> 'tech_name' from owner_pages),
        (select jsonb_array_length(all_asks -> 'fix_requests') from owner_pages)::text,
        (select jsonb_array_length(open -> 'fix_requests') from ann_pages)::text,
        (select jsonb_array_length(all_asks -> 'fix_requests') from ann_pages)::text,
        (select count(*) from ann_pages, jsonb_array_elements(all_asks -> 'fix_requests') f
          where f ->> 'tech_id' <> pg_temp.ann()::text)::text],
  array['ok', '4', 'Dan', '5', '3', '4', '0'],
  'Given open and answered asks, when `ledger.fix_requests_page` is read, then the owner gets every tech''s open asks newest first (with `all` the answered ones too) and a tech only their own'
);

select pg_temp.as_caller(pg_temp.olive());
create temp table half_cursors as select
  pg_temp.state_of($q$select ledger.fix_requests_page(pg_temp.key_pro(), 'all', now(), null, 25)$q$) as at_only,
  pg_temp.state_of(format($q$select ledger.fix_requests_page(pg_temp.key_pro(), 'all', null, %L, 25)$q$,
                          pg_temp.job('c1'))) as id_only;
select pg_temp.as_owner();
select is(
  array[(select at_only from half_cursors), (select id_only from half_cursors)],
  array['22023', '22023'],
  'Given half a cursor (only `before_at` or only `before_id`), when `ledger.fix_requests_page` is read, then the database refuses (SQLSTATE 22023)'
);

select * from finish();
rollback;
