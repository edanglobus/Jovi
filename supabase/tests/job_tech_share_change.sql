-- B260 acceptance: the owner changes a done job's tech share with a correction; the job keeps the
-- new percent and the ledger gets one correction entry for the difference.
-- Spec: agent-os/specs/2026-12-19-0130-job-tech-share-change
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann (35%) is its tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000260a0', '+15550260210', now()),
  ('00000000-0000-0000-0000-0000000260a1', '+15550260211', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000260a0', '+15550260210', 'Olive'),
  ('00000000-0000-0000-0000-0000000260a1', '+15550260211', 'Ann');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000002600a', 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000260ad', '00000000-0000-0000-0000-00000002600a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000260ae', '00000000-0000-0000-0000-00000002600a', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000002600a'::uuid, '00000000-0000-0000-0000-0000000260ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000002600a', '00000000-0000-0000-0000-0000000260ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000002600a', '00000000-0000-0000-0000-0000000260a0', '00000000-0000-0000-0000-0000000260ad', null),
  ('00000000-0000-0000-0000-00000002600a', '00000000-0000-0000-0000-0000000260a1', '00000000-0000-0000-0000-0000000260ae', 35);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000260e1', '00000000-0000-0000-0000-00000002600a', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000260f1', '00000000-0000-0000-0000-00000002600a', '+15551116666', 'Carla', '1 Main St', 4);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000260' || n)::uuid, '00000000-0000-0000-0000-00000002600a',
         '00000000-0000-0000-0000-0000000260f1', '00000000-0000-0000-0000-0000000260e1', '1 Main St',
         '00000000-0000-0000-0000-0000000260a0'
    from unnest(array['c1', 'c2', 'c3', 'c4']) n;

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

-- True when the statement fails with that SQLSTATE; null state means any error.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return state is null or sqlstate = state;
end
$$;

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000260' || n)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000002600a'::uuid $$;
create function pg_temp.olive() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000260a0'::uuid $$;
create function pg_temp.ann() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000260a1'::uuid $$;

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

-- A correction of a Key Pro job as the current caller; cash to Ann, so the move is minus the
-- business share. `extra` carries `tech_percent` (or not).
create function pg_temp.correct(n text, amount bigint, tech_share bigint, business_share bigint,
                                extra jsonb) returns jsonb language sql as $$
  select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job(n),
    jsonb_build_object('amount_cents', amount, 'tech_share_cents', tech_share,
                       'business_share_cents', business_share,
                       'balance_change_cents', 0 - business_share,
                       'reason', 'Share agreed with Ann') || extra)
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.money_of(n text) returns text language sql security definer as $$
  select format('%s %s %s %s', j.amount_cents, j.tech_percent, j.tech_share_cents, j.business_share_cents)
    from jobs.jobs j where j.id = pg_temp.job(n)
$$;
create function pg_temp.moves(n text) returns text[] language sql security definer as $$
  select coalesce(array_agg(format('%s %s', e.kind, e.cents) order by e.kind desc, e.cents), '{}')
    from ledger.entries e where e.job_id = pg_temp.job(n)
$$;
create function pg_temp.footprint() returns text language sql security definer as $$
  select format('%s %s',
    (select md5(string_agg(j::text, ',' order by j.id)) from jobs.jobs j),
    (select md5(coalesce(string_agg(e::text, ',' order by e.id), '')) from ledger.entries e))
$$;
-- The job's correction entries no settlement holds.
create function pg_temp.open_corrections(n text) returns bigint language sql security definer as $$
  select count(*) from ledger.entries e
   where e.job_id = pg_temp.job(n) and e.kind = 'correction'
     and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)
$$;

-- Ann closes c1 to c4 done: $200 cash to her, $40 parts she paid, 35%.
-- 20000 - 4000 = 16000; Ann 35% = 5600 + 4000 parts back = 9600; the business 10400; move -10400.
select pg_temp.walk(n, pg_temp.ann(), array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c3', 'c4']) n;
select pg_temp.as_caller(pg_temp.ann());
select jobs.close_job(pg_temp.key_pro(), pg_temp.job(n), 'done', jsonb_build_object(
  'amount_cents', 20000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[{"name": "Lock", "quantity": 1, "cost_cents": 4000, "paid_by": "tech"}]'::jsonb,
  'tech_share_cents', 9600, 'business_share_cents', 10400, 'balance_change_cents', -10400), null)
  from unnest(array['c1', 'c2', 'c3', 'c4']) n;

-- Olive closes Ann's week: every job's first entry is settled.
select pg_temp.as_caller(pg_temp.olive());
create temp table first_week as
  select ledger.close_settlement(pg_temp.key_pro(), pg_temp.ann()) as answer;
create temp table first_week_before as select
  ledger.settlement_view(pg_temp.key_pro(), (select (answer -> 'settlement' ->> 'id')::uuid from first_week)) as opened;

-- The owner changes the percent

-- c1 at 40%: 16000 * 40% = 6400 + 4000 = 10400; the business 9600; move -9600, correction +800.
select pg_temp.correct('c1', 20000, 10400, 9600, '{"tech_percent": 40}');
select pg_temp.as_owner();
select is(
  array[pg_temp.money_of('c1'), array_to_string(pg_temp.moves('c1'), ', ')],
  array['20000 40 10400 9600', 'job -10400, correction 800'],
  'Given a done job split at 35%, when `jobs.correct_amount` runs with `tech_percent` 40 and the matching shares, then the job keeps 40 in `tech_percent`, the new shares, and one correction entry for the difference; the job''s first entry is unchanged'
);

-- c2 to $300 with no percent: 26000 * 35% = 9100 + 4000 = 13100; the business 16900.
select pg_temp.as_caller(pg_temp.olive());
select pg_temp.correct('c2', 30000, 13100, 16900, '{}');
select pg_temp.as_owner();
select is(
  pg_temp.money_of('c2'),
  '30000 35 13100 16900',
  'Given `money` with no `tech_percent`, when the correction runs, then the job keeps the percent it closed with (as before)'
);

select pg_temp.as_owner();
create temp table before_refused as select pg_temp.footprint() as print;
select pg_temp.as_caller(pg_temp.olive());
create temp table refused as select array[
  pg_temp.fails_with($$select pg_temp.correct('c3', 20000, 20000, 0, '{"tech_percent": 101}')$$, '22023'),
  pg_temp.fails_with($$select pg_temp.correct('c3', 20000, 3840, 16160, '{"tech_percent": -1}')$$, '22023')] as tries;
select pg_temp.as_owner();
select is(
  (select tries from refused) || array[pg_temp.footprint() = (select print from before_refused)],
  array[true, true, true],
  'Given `tech_percent` 101 or -1, when the correction runs, then it is refused and the job and the ledger do not change'
);

select ok(
  pg_temp.fails_with($$update jobs.jobs set tech_percent = 40 where id = pg_temp.job('c4')$$, '55000'),
  'Given a done job, when anyone updates `tech_percent` outside `jobs.correct_amount`, then the lock refuses it (as for the amount and the shares)'
);

select is(
  (select array_agg(format('%s>%s', l.before ->> 'tech_percent', l.after ->> 'tech_percent'))
     from audit.log l
    where l.table_name = 'jobs.jobs' and l.row_id = pg_temp.job('c1')
      and 'tech_percent' = any (l.changed_columns) and l.before ->> 'tech_percent' is not null),
  array['35>40'],
  'Given a percent change, when the audit log is read, then it has a row for `jobs.jobs` `tech_percent` with the old and new value'
);

select pg_temp.as_caller(pg_temp.olive());
create temp table first_week_after as select
  ledger.settlement_view(pg_temp.key_pro(), (select (answer -> 'settlement' ->> 'id')::uuid from first_week)) as opened;
select pg_temp.as_owner();
select is(
  array[pg_temp.open_corrections('c1')::text,
        ((select opened from first_week_after) = (select opened from first_week_before))::text],
  array['1', 'true'],
  'Given a job in a closed settlement, when its percent is corrected, then the new correction entry is in the open week and the settled entries do not change'
);

select pg_temp.as_caller(pg_temp.ann());
select ok(
  pg_temp.fails_with($$select pg_temp.correct('c4', 20000, 10400, 9600, '{"tech_percent": 40}')$$, '42501'),
  'Given a tech of the same business, when they call `jobs.correct_amount` with a percent, then the database refuses (42501)'
);

select * from finish();
rollback;
