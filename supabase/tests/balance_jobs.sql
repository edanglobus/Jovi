-- B381 acceptance: ledger.balances also says how many jobs are behind each balance and when the
-- tech last settled up, the same two facts as Today's balance row (ledger.open_balances, B375).
-- Spec: agent-os/specs/2026-12-23-1433-phone-money-v4
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000381' || lpad(short, 3, '0'))::uuid $$;

-- Seed without triggers: only the ledger matters here, not how each job got done.
set local session_replication_role = replica;

-- Olive owns Key Pro (00a), Bob owns Bob Locks (00b). Techs of Key Pro: Ann, Ben, Cal, Dee, Eve
-- and Fay. Ann and Fay work for Bob Locks too. Hal the helper sees no balance.
insert into identity.users (id, phone, name)
  select pg_temp.u(v.id), '+1555381' || v.n, v.name
    from (values ('0a0', '0010', 'Olive'), ('0a1', '0011', 'Ann'), ('0a2', '0012', 'Ben'),
                 ('0a3', '0013', 'Cal'), ('0a4', '0014', 'Dee'), ('0a5', '0015', 'Eve'),
                 ('0a6', '0016', 'Fay'), ('0a8', '0018', 'Hal'), ('0b0', '0020', 'Bob')) v(id, n, name);
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1a8'), pg_temp.u('00a'), 'helper', 'Helper'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner'),
  (pg_temp.u('1b1'), pg_temp.u('00b'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p
   where r.id in (pg_temp.u('1a0'), pg_temp.u('1b0'))
  union all
  select r.business_id, r.id, 'balance.view_own' from identity.roles r
   where r.id in (pg_temp.u('1a1'), pg_temp.u('1b1'))
  union all
  select pg_temp.u('00a'), pg_temp.u('1a8'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.u(v.b), pg_temp.u(v.p), pg_temp.u(v.r)
    from (values ('00a', '0a0', '1a0'), ('00a', '0a1', '1a1'), ('00a', '0a2', '1a1'),
                 ('00a', '0a3', '1a1'), ('00a', '0a4', '1a1'), ('00a', '0a5', '1a1'),
                 ('00a', '0a6', '1a1'), ('00a', '0a8', '1a8'), ('00b', '0b0', '1b0'),
                 ('00b', '0a1', '1b1'), ('00b', '0a6', '1b1')) v(b, p, r);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.u('2b0'), pg_temp.u('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110381', 'Kevin Brooks', 1),
  (pg_temp.u('3b0'), pg_temp.u('00b'), '+15551110381', 'Other Kevin', 1);

-- One line per ledger entry: its job, tech, kind, cents and the settlement that took it.
-- Ann: 3 jobs, one corrected, never settled. Ben: 1 job settled, 2 after it. Cal: settled twice,
-- 1 job after. Dee: 1 job settled, then corrected twice. Eve: all settled. Fay: nothing here.
-- In Bob Locks Ann and Fay each have a settled job and 2 open ones.
create temp table lines (n int, business text, tech text, job text, kind text, cents bigint, settled text);
insert into lines values
  (1, '00a', '0a1', 'c01', 'job', -20000, null), (2, '00a', '0a1', 'c02', 'job', -10000, null),
  (3, '00a', '0a1', 'c03', 'job', 4000, null), (4, '00a', '0a1', 'c03', 'correction', -5000, null),
  (5, '00a', '0a2', 'c04', 'job', -7000, '5a1'), (6, '00a', '0a2', 'c05', 'job', -10000, null),
  (7, '00a', '0a2', 'c06', 'job', -650, null),
  (8, '00a', '0a3', 'c07', 'job', 1000, '5a2'), (9, '00a', '0a3', 'c08', 'job', 2000, '5a3'),
  (10, '00a', '0a3', 'c09', 'job', 6300, null),
  (11, '00a', '0a4', 'c10', 'job', -3000, '5a4'), (12, '00a', '0a4', 'c10', 'correction', -400, null),
  (13, '00a', '0a4', 'c10', 'correction', -100, null),
  (14, '00a', '0a5', 'c11', 'job', -900, '5a5'),
  (15, '00b', '0a1', 'd01', 'job', -800, '5b1'), (16, '00b', '0a1', 'd02', 'job', -700, null),
  (17, '00b', '0a1', 'd03', 'job', -600, null),
  (18, '00b', '0a6', 'd04', 'job', -500, '5b2'), (19, '00b', '0a6', 'd05', 'job', -400, null),
  (20, '00b', '0a6', 'd06', 'job', -300, null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       number, duration_minutes, status, status_changed_at, tech_id, amount_cents,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents, closed_at)
  select pg_temp.u(l.job), pg_temp.u(l.business), pg_temp.u(replace(l.business, '00', '3') || '0'),
         pg_temp.u(replace(l.business, '00', '2') || '0'), '1 Main St', pg_temp.u('0a0'), '2026-12-01 15:00Z',
         1000 + l.n, 60, 'done', '2026-12-01 17:00Z', pg_temp.u(l.tech), 10000, 'cash', 'tech', 40, 4000, 6000,
         '2026-12-01 17:00Z'
    from lines l where l.kind = 'job';
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents)
  select pg_temp.u('e' || lpad(l.n::text, 2, '0')), pg_temp.u(l.business), pg_temp.u(l.tech),
         pg_temp.u(l.job), l.kind, l.cents
    from lines l;
-- Cal's newer settle-up is written first, so the order of the rows can't give the answer.
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_at) values
  (pg_temp.u('5a1'), pg_temp.u('00a'), pg_temp.u('0a2'), -7000, 1, '2026-12-19 03:00Z'),
  (pg_temp.u('5a3'), pg_temp.u('00a'), pg_temp.u('0a3'), 2000, 1, '2026-12-18 22:00Z'),
  (pg_temp.u('5a2'), pg_temp.u('00a'), pg_temp.u('0a3'), 1000, 1, '2026-12-11 22:00Z'),
  (pg_temp.u('5a4'), pg_temp.u('00a'), pg_temp.u('0a4'), -3000, 1, '2026-12-11 21:00Z'),
  (pg_temp.u('5a5'), pg_temp.u('00a'), pg_temp.u('0a5'), -900, 1, '2026-12-11 20:00Z'),
  (pg_temp.u('5b1'), pg_temp.u('00b'), pg_temp.u('0a1'), -800, 1, '2026-12-20 10:00Z'),
  (pg_temp.u('5b2'), pg_temp.u('00b'), pg_temp.u('0a6'), -500, 1, '2026-12-20 11:00Z');
insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select pg_temp.u(l.business), pg_temp.u(l.settled), pg_temp.u('e' || lpad(l.n::text, 2, '0'))
    from lines l where l.settled is not null;
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

-- One person's read as the API does it; a refusal answers {"error": sqlstate}.
create function pg_temp.balances(person text, business text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true);
  set local role jovi_api;
  begin
    answer := ledger.balances(('00000000-0000-0000-0000-000000381' || business)::uuid);
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return answer;
end
$$;
create function pg_temp.row(tech text, name text, cents bigint, jobs int, settled timestamptz) returns jsonb
language sql as $$
  select jsonb_build_object('tech_id', pg_temp.u(tech), 'tech_name', name, 'balance_cents', cents,
                            'jobs', jobs, 'settled_at', settled)
$$;
create temp table olive as select pg_temp.balances('0a0', '00a') as answer;
create function pg_temp.of(tech text) returns jsonb language sql as $$
  select x from olive, jsonb_array_elements(answer) x where x ->> 'tech_id' = pg_temp.u(tech)::text
$$;

-- Jobs since the last settle-up

select is(pg_temp.of('0a1'), pg_temp.row('0a1', 'Ann', -31000, 3, null),
  'Given a tech with entries on 3 jobs, one of them corrected, and no settle-up, when balances are read, then `jobs` is 3 and `settledAt` is null');
select is(pg_temp.of('0a2'), pg_temp.row('0a2', 'Ben', -10650, 2, '2026-12-19 03:00Z'),
  'Given a settle-up and 2 jobs closed after it, then `jobs` is 2 and `settledAt` is the time of the last settle-up');
select is(pg_temp.of('0a3'), pg_temp.row('0a3', 'Cal', 6300, 1, '2026-12-18 22:00Z'),
  'Given two settle-ups, then `settledAt` is the newer one''s time');
select is(pg_temp.of('0a4'), pg_temp.row('0a4', 'Dee', -500, 1, '2026-12-11 21:00Z'),
  'Given a job settled and then corrected, then it counts once in `jobs`');
select is(pg_temp.of('0a5'), pg_temp.row('0a5', 'Eve', 0, 0, '2026-12-11 20:00Z'),
  'Given everything is settled, then `balanceCents` is 0, `jobs` is 0 and `settledAt` is set');
select is(pg_temp.balances('0a6', '00a'), jsonb_build_array(pg_temp.row('0a6', 'Fay', 0, 0, null)),
  'Given a tech with no entries who reads their own, then one row with `balanceCents` 0, `jobs` 0 and `settledAt` null');
select is(
  (select jsonb_agg(x order by x ->> 'tech_id') from olive, jsonb_array_elements(answer) x
    where x ->> 'balance_cents' <> '0'),
  (select jsonb_agg(to_jsonb(b) order by b.tech_id) from ledger.open_balances(pg_temp.u('00a')) b),
  'Given open and settled entries, then balance, jobs and last settle-up are the same as in `ledger.open_balances` (Today)');

-- Permissions

select is(pg_temp.balances('0a2', '00a'),
  jsonb_build_array(pg_temp.row('0a2', 'Ben', -10650, 2, '2026-12-19 03:00Z')),
  'Given a tech, when they read balances, then they get only their own row, with only their own jobs and last settle-up');
select is(jsonb_build_array(pg_temp.balances('0b0', '00a'), pg_temp.balances('0a8', '00a')),
  '[{"error": "42501"}, {"error": "42501"}]'::jsonb,
  'Given an owner of business B, or a caller without `balance.view_own`, when they read business A''s balances, then the database refuses as before');
select is(jsonb_build_array(pg_temp.of('0a1'), pg_temp.balances('0a1', '00a') -> 0, pg_temp.balances('0a1', '00b') -> 0),
  jsonb_build_array(pg_temp.row('0a1', 'Ann', -31000, 3, null), pg_temp.row('0a1', 'Ann', -31000, 3, null),
                    pg_temp.row('0a1', 'Ann', -1300, 2, '2026-12-20 10:00Z')),
  'Given entries and settle-ups of the same tech in business B, then business A''s `jobs` and `settledAt` don''t count them');
select is(
  (select array_agg(r order by r) from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
    where has_function_privilege(r, 'ledger.balances(uuid)', 'execute')),
  array['jovi_api'],
  'Given `ledger.balances` after the migration, then only `jovi_api` may run it');
select is(
  (select array_agg(format('%s %s %s', p.prosecdef, p.provolatile, p.proconfig)) from pg_proc p
    where p.pronamespace = 'ledger'::regnamespace and p.proname = 'balances'),
  array['t s {"search_path=\"\""}'],
  '`ledger.balances` stays one definer function that only reads, with an empty search path');

select * from finish();
rollback;
