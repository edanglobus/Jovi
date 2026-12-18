-- B265 acceptance: the settlement export keeps its audit row through its own door,
-- audit.record_settlement_export(business, settlement, jobs), called by the API before the file is
-- built. Spec: agent-os/specs/2026-12-19-0026-export-audit-door
-- Door the builder must match (the API maps it):
--   ok:  one audit.log row: action export.run, table ledger.settlements, row id the settlement,
--        actor auth.uid(), after only {"jobs": n} (ADR 0011); returns its id
--   no caller, not a member (live), settlement not in the business, or neither export.run nor
--   (own settlement and balance.view_own), live: 42501 (API: 403 after a good read)
--   jobs null or below 0: 22023
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

select has_function('audit', 'record_settlement_export', array['uuid', 'uuid', 'integer'],
  'audit.record_settlement_export(business, settlement, jobs) exists');

-- Olive owns Key Pro; Ann and Dan are its techs; Bea keeps the books (balance.view_all, no
-- export.run). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002650a0', '+15550026510', now()),
  ('00000000-0000-0000-0000-0000002650a1', '+15550026511', now()),
  ('00000000-0000-0000-0000-0000002650a3', '+15550026513', now()),
  ('00000000-0000-0000-0000-0000002650a4', '+15550026514', now()),
  ('00000000-0000-0000-0000-0000002650b0', '+15550026520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002650a0', '+15550026510', 'Olive'),
  ('00000000-0000-0000-0000-0000002650a1', '+15550026511', 'Ann'),
  ('00000000-0000-0000-0000-0000002650a3', '+15550026513', 'Dan'),
  ('00000000-0000-0000-0000-0000002650a4', '+15550026514', 'Bea'),
  ('00000000-0000-0000-0000-0000002650b0', '+15550026520', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000026500a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000026500b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002650ad', '00000000-0000-0000-0000-00000026500a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002650ae', '00000000-0000-0000-0000-00000026500a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002650af', '00000000-0000-0000-0000-00000026500a', 'books', 'Books'),
  ('00000000-0000-0000-0000-0000002650bd', '00000000-0000-0000-0000-00000026500b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.key = 'owner' and r.business_id::text like '00000000-0000-0000-0000-0000002650%'
  union all
  select '00000000-0000-0000-0000-00000026500a', '00000000-0000-0000-0000-0000002650ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000026500a', '00000000-0000-0000-0000-0000002650af', k
    from unnest(array['balance.view_all', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000026500a', '00000000-0000-0000-0000-0000002650a0', '00000000-0000-0000-0000-0000002650ad'),
  ('00000000-0000-0000-0000-00000026500a', '00000000-0000-0000-0000-0000002650a1', '00000000-0000-0000-0000-0000002650ae'),
  ('00000000-0000-0000-0000-00000026500a', '00000000-0000-0000-0000-0000002650a3', '00000000-0000-0000-0000-0000002650ae'),
  ('00000000-0000-0000-0000-00000026500a', '00000000-0000-0000-0000-0000002650a4', '00000000-0000-0000-0000-0000002650af'),
  ('00000000-0000-0000-0000-00000026500b', '00000000-0000-0000-0000-0000002650b0', '00000000-0000-0000-0000-0000002650bd');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000002650e1', '00000000-0000-0000-0000-00000026500a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000002650e3', '00000000-0000-0000-0000-00000026500b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000002650f1', '00000000-0000-0000-0000-00000026500a', '+15551126511', 'Carla', '1 Main St', 3),
  ('00000000-0000-0000-0000-0000002650f3', '00000000-0000-0000-0000-00000026500b', '+15553326511', 'Bea', null, 1);

create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002650' || n)::uuid
$$;

create function pg_temp.done(n text, business text, customer text, job_type text, tech text, amount bigint)
returns void language plpgsql as $$
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  values (pg_temp.id(done.n), pg_temp.id(done.business), pg_temp.id(done.customer), pg_temp.id(done.job_type),
          '1 Main St', pg_temp.id(done.tech), '2026-08-01 12:00Z');
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'card', paid_to = 'business',
         tech_percent = 40, tech_share_cents = done.amount * 4 / 10, business_share_cents = done.amount - done.amount * 4 / 10,
         closed_at = now() - interval '2 days', closed_by = pg_temp.id(done.tech)
   where id = pg_temp.id(done.n);
  insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_at)
  values (pg_temp.id('d' || right(done.n, 1)), pg_temp.id(done.business), pg_temp.id(done.tech),
          pg_temp.id(done.n), 'job', done.amount * 4 / 10, now() - interval '2 days');
end
$$;

create function pg_temp.settle(n text, business text, tech text, moves text[]) returns void
language sql as $$
  insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_by, closed_at)
  select pg_temp.id(settle.n), pg_temp.id(settle.business), pg_temp.id(settle.tech), sum(e.cents), count(*),
         pg_temp.id('a0'), now()
    from ledger.entries e where e.id = any (select pg_temp.id(m) from unnest(settle.moves) m);
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select pg_temp.id(settle.business), pg_temp.id(settle.n), pg_temp.id(m) from unnest(settle.moves) m;
$$;

-- Ann's settlement 51 (2 jobs), Dan's 52 (1 job), Bob's 5b.
select pg_temp.done('c1', '0a', 'f1', 'e1', 'a1', 18375);
select pg_temp.done('c2', '0a', 'f1', 'e1', 'a1', 4000);
select pg_temp.done('c3', '0a', 'f1', 'e1', 'a3', 5000);
select pg_temp.done('cb', '0b', 'f3', 'e3', 'b0', 2500);
select pg_temp.settle('51', '0a', 'a1', array['d1', 'd2']);
select pg_temp.settle('52', '0a', 'a3', array['d3']);
select pg_temp.settle('5b', '0b', 'b0', array['db']);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- plpgsql and execute, so the file loads before the door exists (red step).
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

create function pg_temp.door(business text, settlement text, jobs integer) returns text
language sql as $$
  select format('select audit.record_settlement_export(%L, %L, %s)', pg_temp.id(door.business),
                pg_temp.id(door.settlement), coalesce(door.jobs::text, 'null'))
$$;

-- Audit rows on one settlement by one actor, read as the database owner.
create function pg_temp.rows(settlement text, actor text) returns bigint
language sql security definer as $$
  select count(*) from audit.log
   where action = 'export.run' and table_name = 'ledger.settlements' and row_id = pg_temp.id(rows.settlement)
     and actor_user_id = pg_temp.id(rows.actor)
$$;

-- The owner, another tech's settlement.
select pg_temp.as_caller('a0');
select lives_ok(pg_temp.door('0a', '52', 2),
  'Given an owner with export.run and a settlement of their business, when the door is called with 2 jobs, then it is kept');
reset role;
select results_eq(
  $$ select actor_user_id, action, table_name, row_id, array(select jsonb_object_keys(after))
       from audit.log where action = 'export.run' and table_name = 'ledger.settlements'
        and business_id = '00000000-0000-0000-0000-00000026500a' $$,
  $$ values ('00000000-0000-0000-0000-0000002650a0'::uuid, 'export.run', 'ledger.settlements',
             '00000000-0000-0000-0000-000000265052'::uuid, array['jobs']) $$,
  'Given an owner with export.run and a settlement of their business, when the door is called with 2 jobs, then one audit row is written: action export.run, table ledger.settlements, row id the settlement''s id, actor the caller, after holds only jobs');

-- Ann, her own settlement and Dan's.
select pg_temp.as_caller('a1');
select lives_ok(pg_temp.door('0a', '51', 2),
  'Given a tech without export.run and their own settlement, when the door is called, then it is kept');
select is(pg_temp.rows('51', 'a1'), 1::bigint,
  'Given a tech without export.run and their own settlement, when the door is called, then the row is written');
select pg_temp.as_caller('a1');
select ok(pg_temp.fails_with(pg_temp.door('0a', '52', 1), '42501') and pg_temp.rows('52', 'a1') = 0,
  'Given a tech without export.run and another tech''s settlement, when the door is called, then 42501 and no row');

-- Bea: balance.view_all, no export.run.
select pg_temp.as_caller('a4');
select ok(pg_temp.fails_with(pg_temp.door('0a', '52', 1), '42501') and pg_temp.rows('52', 'a4') = 0,
  'Given a person with balance.view_all but no export.run (checked live), when the door is called for another tech''s settlement, then 42501 and no row');

-- Other businesses.
select pg_temp.as_caller('b0');
select ok(pg_temp.fails_with(pg_temp.door('0a', '52', 1), '42501') and pg_temp.rows('52', 'b0') = 0,
  'Given a caller not in the business, when the door is called, then 42501 and no row');
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with(pg_temp.door('0a', '5b', 1), '42501') and pg_temp.rows('5b', 'a0') = 0,
  'Given a settlement of business B called with business A, when the door is called, then 42501 and no row');

-- No caller.
reset role;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role jovi_api;
select ok(pg_temp.fails_with(pg_temp.door('0a', '52', 1), '42501'),
  'Given no caller (auth.uid() null), when the door is called, then 42501');

-- Bad job counts. Olive's one good row on 52 (above) stays the only one.
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with(pg_temp.door('0a', '52', -1), '22023') and pg_temp.rows('52', 'a0') = 1,
  'Given a job count of -1, when the door is called, then 22023 and no row');
select ok(pg_temp.fails_with(pg_temp.door('0a', '52', null), '22023') and pg_temp.rows('52', 'a0') = 1,
  'Given a job count of null, when the door is called, then 22023 and no row');

-- Live, not the token: an owner whose export.run was removed since.
reset role;
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.id('ad') and permission_key = 'export.run';
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with(pg_temp.door('0a', '51', 2), '42501') and pg_temp.rows('51', 'a0') = 0,
  'Given an owner whose export.run was removed after the token was issued, when the door is called for another tech''s settlement, then 42501 and no row');

-- Grants: jovi_api only, definer with an empty search path.
reset role;
select results_eq(
  $$ select has_function_privilege('jovi_api', p.oid, 'execute'),
            has_function_privilege('authenticated', p.oid, 'execute'),
            has_function_privilege('anon', p.oid, 'execute'),
            has_function_privilege('service_role', p.oid, 'execute'),
            has_function_privilege('public', p.oid, 'execute')
       from pg_proc p where p.oid = to_regprocedure('audit.record_settlement_export(uuid, uuid, integer)') $$,
  $$ values (true, false, false, false, false) $$,
  'Given the function, when its grants are read, then only jovi_api may execute it');
select results_eq(
  -- proconfig is text[] in the "C" collation: compare inside the query, not row to row.
  $$ select p.prosecdef, p.proconfig = array['search_path=""']
       from pg_proc p where p.oid = to_regprocedure('audit.record_settlement_export(uuid, uuid, integer)') $$,
  $$ values (true, true) $$,
  'Given the function, when it is read, then it is security definer with search_path = ''''');

select * from finish();
rollback;
