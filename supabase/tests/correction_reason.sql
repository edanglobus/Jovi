-- B259 acceptance: the owner types why an amount changed; the correction line keeps it.
-- Spec: agent-os/specs/2026-12-19-0026-correction-reason
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech. Bob owns Bob
-- Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000259a0', '+15550259210', now()),
  ('00000000-0000-0000-0000-0000000259a1', '+15550259211', now()),
  ('00000000-0000-0000-0000-0000000259b0', '+15550259220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000259a0', '+15550259210', 'Olive'),
  ('00000000-0000-0000-0000-0000000259a1', '+15550259211', 'Ann'),
  ('00000000-0000-0000-0000-0000000259b0', '+15550259220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000002590a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000002590b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000259ad', '00000000-0000-0000-0000-00000002590a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000259ae', '00000000-0000-0000-0000-00000002590a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000259bd', '00000000-0000-0000-0000-00000002590b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000002590a'::uuid, '00000000-0000-0000-0000-0000000259ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000002590b', '00000000-0000-0000-0000-0000000259bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000002590a', '00000000-0000-0000-0000-0000000259ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000002590a', '00000000-0000-0000-0000-0000000259a0', '00000000-0000-0000-0000-0000000259ad', null),
  ('00000000-0000-0000-0000-00000002590a', '00000000-0000-0000-0000-0000000259a1', '00000000-0000-0000-0000-0000000259ae', 35),
  ('00000000-0000-0000-0000-00000002590b', '00000000-0000-0000-0000-0000000259b0', '00000000-0000-0000-0000-0000000259bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000259e1', '00000000-0000-0000-0000-00000002590a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000259e3', '00000000-0000-0000-0000-00000002590b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000259f1', '00000000-0000-0000-0000-00000002590a', '+15551115555', 'Carla', '1 Main St', 4),
  ('00000000-0000-0000-0000-0000000259f3', '00000000-0000-0000-0000-00000002590b', '+15553337777', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000259' || n)::uuid, '00000000-0000-0000-0000-00000002590a',
         '00000000-0000-0000-0000-0000000259f1', '00000000-0000-0000-0000-0000000259e1', '1 Main St',
         '00000000-0000-0000-0000-0000000259a0'
    from unnest(array['c1', 'c2', 'c3']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000259c0', '00000000-0000-0000-0000-00000002590b', '00000000-0000-0000-0000-0000000259f3',
   '00000000-0000-0000-0000-0000000259e3', '9 Elm St', '00000000-0000-0000-0000-0000000259b0');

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
  select ('00000000-0000-0000-0000-0000000259' || n)::uuid
$$;

create function pg_temp.key_pro() returns uuid language sql as $$
  select '00000000-0000-0000-0000-00000002590a'::uuid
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

-- A correction of a Key Pro job as the current caller: 30% to Ann, paid in cash to her.
create function pg_temp.correct(n text, amount bigint, extra jsonb) returns jsonb language sql as $$
  select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job(n),
    jsonb_build_object('amount_cents', amount, 'tech_share_cents', amount * 30 / 100,
                       'business_share_cents', amount - amount * 30 / 100,
                       'balance_change_cents', 0 - (amount - amount * 30 / 100)) || extra)
$$;

-- What a refused correction could change, read as the database owner.
create function pg_temp.footprint() returns text language sql security definer as $$
  select format('%s %s',
    (select md5(string_agg(j::text, ',' order by j.id)) from jobs.jobs j),
    (select md5(coalesce(string_agg(e::text, ',' order by e.id), '')) from ledger.entries e))
$$;

-- Ann closes c1, c2 and c3 done: $200 cash to her, 30%.
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000259a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c3']) n;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000259a1');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job(n), 'done', jsonb_build_object(
  'amount_cents', 20000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 30,
  'parts', '[]'::jsonb, 'tech_share_cents', 6000, 'business_share_cents', 14000,
  'balance_change_cents', -14000), null)
  from unnest(array['c1', 'c2', 'c3']) n;

-- The owner corrects with a reason

select pg_temp.as_caller('00000000-0000-0000-0000-0000000259a0');
select pg_temp.correct('c1', 30000, '{"reason": "  Customer paid for a second lock  "}');
select pg_temp.as_owner();
select is(
  (select array_agg(format('%s %s', e.cents, to_jsonb(e) ->> 'reason')) from ledger.entries e
    where e.job_id = pg_temp.job('c1') and e.kind = 'correction'),
  array['-7000 Customer paid for a second lock'],
  'Given the owner corrects a done job with a reason, when the correction moves money, then the new correction entry keeps the reason, trimmed'
);

select pg_temp.as_owner();
create temp table before_refused as select pg_temp.footprint() as print;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000259a0');
create temp table refused as select array[
  pg_temp.fails_with($$select pg_temp.correct('c2', 25000, '{}')$$, '22023'),
  pg_temp.fails_with($$select pg_temp.correct('c2', 25000, '{"reason": "   "}')$$, '22023'),
  pg_temp.fails_with(format('select pg_temp.correct(%L, 25000, %L)', 'c2',
                            jsonb_build_object('reason', repeat('a', 301))), '22023')] as tries;
select pg_temp.as_owner();
select is(
  (select tries from refused) || array[pg_temp.footprint() = (select print from before_refused)],
  array[true, true, true, true],
  'Given a correction with no reason, a blank one or one over 300 characters, when `jobs.correct_amount` runs, then it refuses (22023) and the job and ledger do not change'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000259a0');
create temp table same_move as
  select pg_temp.correct('c3', 20000, '{"reason": "Checked, no change"}') as answer;
select pg_temp.as_owner();
select is(
  array[(select (answer ->> 'correction_cents')::int from same_move),
        (select count(*)::int from ledger.entries e
          where e.job_id = pg_temp.job('c3') and e.kind = 'correction')],
  array[0, 0],
  'Given a correction that moves nothing (difference 0), when it runs, then no entry is written'
);

-- The table

select ok(
  pg_temp.fails_with($q$insert into ledger.entries (business_id, tech_id, job_id, kind, cents, reason)
    values ('00000000-0000-0000-0000-00000000259a', '00000000-0000-0000-0000-0000000259a1',
            '00000000-0000-0000-0000-0000000259c2', 'job', 100, 'Not a correction')$q$, '23514'),
  'Given a job entry, when one is inserted with a reason, then the table refuses it (only a correction has a reason)'
);

select ok(
  pg_temp.fails_with($q$update ledger.entries set reason = 'Other words' where kind = 'correction'$q$, 'P0001')
  and pg_temp.fails_with($q$delete from ledger.entries where reason is not null$q$, 'P0001'),
  'Given a correction entry with a reason, when someone updates or deletes it, then it is refused (append-only)'
);

select is(
  (select array_agg(l.after ->> 'reason') from audit.log l
    where l.table_name = 'ledger.entries' and l.after ->> 'kind' = 'correction'),
  array['changed'],
  'Given a correction with a reason, when the audit log is read, then its row has `reason` "changed", never the words'
);

-- The tech reads their lines

select pg_temp.as_caller('00000000-0000-0000-0000-0000000259a1');
create temp table ann_lines as
  select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000259a1', null, null, 50) as page;
select pg_temp.as_owner();
select is(
  (select array_agg(format('%s %s', l ->> 'kind', l -> 'reason') order by l ->> 'kind', l ->> 'cents')
     from ann_lines, jsonb_array_elements(page -> 'entries') l
    where (l ->> 'job_id')::uuid = pg_temp.job('c1')),
  array['correction "Customer paid for a second lock"', 'job null'],
  'Given a tech with a correction line, when `ledger.entries_page` is read, then the line answers its reason; a job line answers null'
);

-- Grants

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['ledger.record_job_correction(uuid,uuid,uuid,bigint,text)',
                       'jobs.correct_amount(uuid,uuid,jsonb)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where case when to_regprocedure(f) is null then true
               else has_function_privilege(r, to_regprocedure(f), 'EXECUTE')
                    <> (r = 'jovi_api' and f like 'jobs.correct_amount%') end)
  || (select coalesce(array_agg('old 4-argument door still there'::text), '{}')
        where to_regprocedure('ledger.record_job_correction(uuid,uuid,uuid,bigint)') is not null),
  '{}'::text[],
  'Given the new and changed functions, when grants are checked, then `record_job_correction` runs for no one and `correct_amount` only for the API role'
);

select * from finish();
rollback;
