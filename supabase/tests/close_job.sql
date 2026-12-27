-- B16 acceptance: close job, ledger moves and idempotency keys.
-- Spec: agent-os/specs/2026-12-14-0400-close-job
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%); Ann (30%), Dan and
-- Eve (disabled) are its techs, Hal only accepts offers. Bob owns Bob Locks and does his own jobs;
-- Dan is a tech there too.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', now()),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', now()),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', now()),
  ('00000000-0000-0000-0000-0000000040a4', '+15550004014', now()),
  ('00000000-0000-0000-0000-0000000040a5', '+15550004015', now()),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', 'Olive'),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', 'Ann'),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', 'Dan'),
  ('00000000-0000-0000-0000-0000000040a4', '+15550004014', 'Eve'),
  ('00000000-0000-0000-0000-0000000040a5', '+15550004015', 'Hal'),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000400a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000400b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000040ad', '00000000-0000-0000-0000-00000000400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000040ae', '00000000-0000-0000-0000-00000000400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000040af', '00000000-0000-0000-0000-00000000400a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000040bd', '00000000-0000-0000-0000-00000000400b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000040be', '00000000-0000-0000-0000-00000000400b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000400a'::uuid, '00000000-0000-0000-0000-0000000040ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040af', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a0', '00000000-0000-0000-0000-0000000040ad', null),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-0000000040ae', 30),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-0000000040ae', null),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a4', '00000000-0000-0000-0000-0000000040ae', null),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a5', '00000000-0000-0000-0000-0000000040af', null),
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040b0', '00000000-0000-0000-0000-0000000040bd', null),
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-0000000040be', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000040e1', '00000000-0000-0000-0000-00000000400a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000040e3', '00000000-0000-0000-0000-00000000400b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-00000000400a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000040f3', '00000000-0000-0000-0000-00000000400b', '+15553334444', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000040' || n)::uuid, '00000000-0000-0000-0000-00000000400a',
         '00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-0000000040e1', '1 Main St',
         '00000000-0000-0000-0000-0000000040a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'd1', 'd2', 'd3', 'd4', 'd5']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000040c0', '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040f3',
   '00000000-0000-0000-0000-0000000040e3', '9 Elm St', '00000000-0000-0000-0000-0000000040b0');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Runs as a signed-in user straight on the database, like the app would.
create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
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
  select ('00000000-0000-0000-0000-0000000040' || n)::uuid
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

-- Money as the API sends it, for a $200 job with $30 parts of the tech and $10 of the business.
create function pg_temp.money(tech_share bigint default 7800, business_share bigint default 12200)
returns jsonb language sql as $$
  select jsonb_build_object(
    'amount_cents', 20000,
    'parts', jsonb_build_array(
      jsonb_build_object('name', 'Cylinder', 'quantity', 1, 'cost_cents', 3000, 'paid_by', 'tech'),
      jsonb_build_object('name', 'Screws', 'quantity', 2, 'cost_cents', 1000, 'paid_by', 'business')),
    'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 30,
    'tech_share_cents', tech_share, 'business_share_cents', business_share,
    'balance_change_cents', 0 - business_share)
$$;

-- Closes a job of Key Pro as the current caller.
create function pg_temp.done(n text, money jsonb default pg_temp.money()) returns jsonb language sql as $$
  select jobs.close_job('00000000-0000-0000-0000-00000000400a', pg_temp.job(n), 'done', money, null)
$$;
create function pg_temp.cancel(n text) returns jsonb language sql as $$
  select jobs.close_job('00000000-0000-0000-0000-00000000400a', pg_temp.job(n), 'customer_canceled', null, 'No one home')
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.moves(n text) returns bigint[] language sql security definer as $$
  select coalesce(array_agg(e.cents order by e.created_at), '{}') from ledger.entries e where e.job_id = pg_temp.job(n)
$$;
create function pg_temp.row_of(n text) returns jsonb language sql security definer as $$
  select to_jsonb(j) - array['id', 'business_id', 'customer_id', 'job_type_id', 'address', 'scheduled_at', 'urgent',
                              'quoted_price_cents', 'lead_source', 'notes', 'custom_fields', 'created_by',
                              'created_at', 'updated_at', 'deleted_at', 'status_changed_at', 'closed_at', 'accepted_at',
                              'number', 'job_percent', 'duration_minutes']
    from jobs.jobs j where j.id = pg_temp.job(n)
$$;
create function pg_temp.parts_of(n text) returns text[] language sql security definer as $$
  select coalesce(array_agg(format('%s x%s %s %s', p.name, p.quantity, p.cost_cents, p.paid_by) order by p.line), '{}')
    from jobs.job_parts p where p.job_id = pg_temp.job(n)
$$;

-- c1, c2, c5, c8, c9, d3 are Ann's; d1 Dan's; d2 Ann's for the owner to close; Bob does c0.
select pg_temp.walk('c1', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c2', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way']);
select pg_temp.walk('c3', '00000000-0000-0000-0000-0000000040a1', array['accepted']);
select pg_temp.walk('c4', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way']);
select pg_temp.walk('c5', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c7', null, array['offered']);
select pg_temp.walk('c8', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c9', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d1', '00000000-0000-0000-0000-0000000040a3', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d2', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d3', '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d4', '00000000-0000-0000-0000-0000000040a4', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d5', '00000000-0000-0000-0000-0000000040a5', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c0', '00000000-0000-0000-0000-0000000040b0', array['accepted', 'on_the_way', 'arrived']);
update jobs.jobs set deleted_at = now() where id = pg_temp.job('d3');
update identity.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000040a4';

-- Reading before close

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select is(
  jobs.close_view('00000000-0000-0000-0000-00000000400a', pg_temp.job('c1'), 'done'),
  jsonb_build_object('outcome', 'ready', 'tech_id', '00000000-0000-0000-0000-0000000040a1',
                     'tech_percent', 30, 'business_percent', 40, 'tech_owns', false, 'job_percent', null,
                     'job_type_percent', null, 'tax_basis_points', null, 'tech_shares_tax', false),
  'Given the tech''s arrived job, when it is read for close, then the answer has the tech and both percents'
);

-- Done

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select is(
  pg_temp.done('c1') ->> 'outcome', 'closed', 'Given the tech''s arrived job, when they close it as done, then it closes'
);
select pg_temp.as_owner();
select is(
  array[pg_temp.row_of('c1'), to_jsonb(pg_temp.parts_of('c1')), to_jsonb(pg_temp.moves('c1')),
        to_jsonb((select closed_at is not null from jobs.jobs where id = pg_temp.job('c1')))],
  array[jsonb_build_object('status', 'done', 'tech_id', '00000000-0000-0000-0000-0000000040a1',
                           'amount_cents', 20000, 'payment_method', 'cash', 'paid_to', 'tech',
                           'tech_percent', 30, 'tech_share_cents', 7800, 'business_share_cents', 12200,
                           'closed_by', '00000000-0000-0000-0000-0000000040a1', 'cancel_reason', null,
                           'tax_basis_points', null, 'tax_cents', null, 'tech_shares_tax', false,
                           'is_copy', false, 'import_id', null, 'import_sheet', null, 'import_row', null,
                           'imported_customer_name', null, 'imported_tech_name', null),
        '["Cylinder x1 3000 tech", "Screws x2 1000 business"]'::jsonb, '[-12200]'::jsonb, 'true'::jsonb],
  'Given the tech''s arrived job, when they close it as done with money, then the job keeps its money, closer and time, its part lines are saved and one ledger move for the tech has the balance change'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select ok(
  pg_temp.fails_with($q$select pg_temp.done('c5', pg_temp.money(7800, 12000))$q$, '23514'),
  'Given a close whose shares don''t add up to the amount, when it is saved, then the database rejects it'
);
select ok(
  pg_temp.fails_with($q$select pg_temp.done('c5', pg_temp.money() || '{"balance_change_cents": 7800}')$q$, '22023'),
  'Given a ledger move that does not match the shares and who was paid, when it is saved, then the database rejects it'
);
select ok(
  pg_temp.fails_with($q$select jobs.close_job('00000000-0000-0000-0000-00000000400a', pg_temp.job('c5'), 'customer_canceled', null, null)$q$, '22023'),
  'Given a customer canceled close with no reason, when it is saved, then the database rejects it'
);

-- No tech holds a new job, so the owner asks.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select is(
  array[pg_temp.done('c6') ->> 'outcome', jobs.close_view('00000000-0000-0000-0000-00000000400a', pg_temp.job('c6'), 'done') ->> 'outcome'],
  array['illegal', 'illegal'],
  'Given a job nobody took, when it is closed as done, then the answer is illegal'
);
select pg_temp.as_owner();
select is(
  array[(select status from jobs.jobs where id = pg_temp.job('c6')), cardinality(pg_temp.moves('c6'))::text],
  array['new', '0'],
  'Given a job nobody took, when it is closed as done, then nothing is saved'
);

-- Customer canceled

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select is(
  array[pg_temp.cancel('c3') ->> 'outcome', pg_temp.cancel('c4') ->> 'outcome', pg_temp.cancel('c5') ->> 'outcome'],
  array['closed', 'closed', 'closed'],
  'Given an accepted, on the way or arrived job, when it is closed as customer canceled, then it closes'
);
select pg_temp.as_owner();
select is(
  (select array_agg(format('%s %s %s %s', status, cancel_reason, amount_cents is null, cardinality(pg_temp.moves(n))) order by n)
     from jobs.jobs j, unnest(array['c3', 'c4', 'c5']) n where j.id = pg_temp.job(n)),
  array['canceled No one home t 0', 'canceled No one home t 0', 'canceled No one home t 0'],
  'Given a customer canceled close, when it is saved, then the job is canceled with its reason and no ledger move'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select is(
  array[pg_temp.cancel('c6') ->> 'outcome', pg_temp.cancel('c7') ->> 'outcome'],
  array['illegal', 'illegal'],
  'Given a new or offered job, when it is closed as customer canceled, then the answer is illegal'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select is(
  array[pg_temp.done('c1') ->> 'outcome', pg_temp.cancel('c1') ->> 'outcome', pg_temp.done('c3') ->> 'outcome',
        cardinality(pg_temp.moves('c1'))::text],
  array['illegal', 'illegal', 'illegal', '1'],
  'Given a done or canceled job, when it is closed again, then the answer is illegal and no second move is written'
);

select is(
  array[pg_temp.done('d1') ->> 'outcome', pg_temp.done('d3') ->> 'outcome',
        jobs.close_job('00000000-0000-0000-0000-00000000400a', pg_temp.job('c0'), 'done', pg_temp.money(), null) ->> 'outcome',
        jobs.close_view('00000000-0000-0000-0000-00000000400a', pg_temp.job('d1'), 'done') ->> 'outcome'],
  array['not_found', 'not_found', 'not_found', 'not_found'],
  'Given another tech''s job, a deleted job, or a job of another business, when the tech closes it, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select pg_temp.done('d2');
select pg_temp.as_owner();
select is(
  array[(select closed_by::text from jobs.jobs where id = pg_temp.job('d2')),
        (select tech_id::text from ledger.entries where job_id = pg_temp.job('d2'))],
  array['00000000-0000-0000-0000-0000000040a0', '00000000-0000-0000-0000-0000000040a1'],
  'Given the owner and a tech''s arrived job, when the owner closes it, then the owner is the closer and the move is the tech''s'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a5');
select ok(pg_temp.fails_with($q$select pg_temp.done('d5')$q$, '42501')
          and pg_temp.fails_with($q$select jobs.close_view('00000000-0000-0000-0000-00000000400a', pg_temp.job('d5'), 'done')$q$, '42501'),
  'Given a caller without job.close, when they close, then the database rejects it');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a4');
select ok(pg_temp.fails_with($q$select pg_temp.done('d4')$q$, '42501'),
  'Given a disabled tech, when they close their job, then the database rejects it');

-- Ledger

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040b0');
select jobs.close_job('00000000-0000-0000-0000-00000000400b', pg_temp.job('c0'), 'done', pg_temp.money(), null);
select pg_temp.as_user('00000000-0000-0000-0000-0000000040a0');
create temp table app_insert as select pg_temp.fails_with($q$insert into ledger.entries (business_id, tech_id, kind, cents, job_id) values ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a0', 'job', 1, gen_random_uuid())$q$, '42501') as refused;
select pg_temp.as_owner();
select ok(
  pg_temp.fails_with($q$update ledger.entries set cents = 0$q$, 'P0001')
  and pg_temp.fails_with($q$delete from ledger.entries$q$, 'P0001')
  -- cascade: settlements (B18) point at entries, and a plain truncate stops at that key first.
  and pg_temp.fails_with($q$truncate ledger.entries cascade$q$, 'P0001')
  and exists (select 1 from pg_trigger where tgname = 'refuse_truncate' and tgrelid = 'ledger.entries'::regclass)
  and (select refused from app_insert),
  'Given a ledger row, when anyone updates, deletes or truncates it, then the database rejects it; signed-in users can''t insert one'
);

select pg_temp.as_user('00000000-0000-0000-0000-0000000040a1');
create temp table seen_by_ann as select business_id, tech_id from ledger.entries;
select pg_temp.as_user('00000000-0000-0000-0000-0000000040a3');
create temp table seen_by_dan as select business_id, tech_id from ledger.entries;
select pg_temp.as_user('00000000-0000-0000-0000-0000000040a0');
create temp table seen_by_olive as select business_id, tech_id from ledger.entries;
select pg_temp.as_owner();
select is(
  array[(select count(*) from seen_by_ann where tech_id = '00000000-0000-0000-0000-0000000040a1'),
        (select count(*) from seen_by_ann), (select count(*) from seen_by_dan),
        (select count(*) from seen_by_olive where business_id = '00000000-0000-0000-0000-00000000400a'),
        (select count(*) from seen_by_olive)],
  array[2::bigint, 2, 0, 2, 2],
  'Given ledger moves, when a tech reads them, then they see only their own; the owner sees the business''s and nobody sees another business''s'
);

-- Audit

select is(
  (select array_agg(format('%s.%s', c.table_name, c.column_name) order by c.table_name, c.column_name)
     from audit.columns c
    where c.personal
      and c.table_name in ('jobs.jobs', 'jobs.job_parts', 'ledger.entries', 'platform.idempotency_keys')),
  array['jobs.jobs.address', 'jobs.jobs.cancel_reason', 'jobs.jobs.custom_fields',
        'jobs.jobs.imported_customer_name', 'jobs.jobs.imported_tech_name', 'jobs.jobs.notes',
        'ledger.entries.reason', 'platform.idempotency_keys.answer'],
  'Given the new tables and columns, when their audit is checked, then amounts are not personal; the cancel reason and the stored answer are'
);

-- Idempotency keys

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select is(
  array[
    platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000001', repeat('a', 64)),
    (select platform.save_idempotency_answer('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000001', '{"job": 1}')) - 'never',
    platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000001', repeat('a', 64)),
    platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000001', repeat('b', 64))],
  array['{"outcome": "new"}'::jsonb, '{}'::jsonb, '{"outcome": "repeat", "answer": {"job": 1}}'::jsonb, '{"outcome": "reused"}'::jsonb],
  'Given an idempotency key, when it is claimed, answered and claimed again, then it is new, then repeat with its answer; another request is reused'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a3');
select is(
  array[platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000001', repeat('a', 64)),
        platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400b', '00000000-0000-4000-8000-000000000002', repeat('c', 64))],
  array['{"outcome": "new"}'::jsonb, '{"outcome": "new"}'::jsonb],
  'Given a key claimed by one person, when another person sends the same key and request, then it is new for them'
);
select is(
  platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000002', repeat('c', 64)),
  '{"outcome": "new"}'::jsonb,
  'Given a person in two businesses, when they use one key in both, then it is new in each'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select ok(
  pg_temp.fails_with($q$select platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400b', '00000000-0000-4000-8000-000000000001', repeat('a', 64))$q$, '42501'),
  'Given a business the caller is not in, when they claim a key there, then the database rejects it'
);
select pg_temp.as_owner();
update platform.idempotency_keys set created_at = now() - interval '25 hours'
 where key = '00000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-0000-0000-0000000040a1';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select is(
  platform.claim_idempotency_key('00000000-0000-0000-0000-00000000400a', '00000000-0000-4000-8000-000000000001', repeat('a', 64)),
  '{"outcome": "reused"}'::jsonb,
  'Given a key claimed more than 24 hours ago, when it comes again, then it is reused and its answer never comes back'
);

select pg_temp.as_owner();
select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['jobs.close_view(uuid,uuid,text)', 'jobs.close_job(uuid,uuid,text,jsonb,text)',
                       'platform.claim_idempotency_key(uuid,uuid,text)',
                       'platform.save_idempotency_answer(uuid,uuid,jsonb)',
                       'ledger.record_job_close(uuid,uuid,uuid,bigint)', 'ledger.job_move_cents(uuid)',
                       'identity.split_percents(uuid,uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and (f like 'jobs.%' or f like 'platform.%'))),
  '{}'::text[],
  'Given the close, key and ledger functions, when their grants are checked, then only the API role runs the API''s ones and nobody runs the doors'
);

-- What the close answers a tech (B433). Notes and custom fields so there is something to hide.

select pg_temp.as_owner();
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by)
  select pg_temp.job(n), '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
         '00000000-0000-0000-0000-0000000040e1', '1 Main St', 'Gate code 1234', '{"car_make": "Honda"}',
         '00000000-0000-0000-0000-0000000040a0'
    from unnest(array['a8', 'a9']) n;
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000040a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['a8', 'a9']) n;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
create temp table hidden as
  select pg_temp.done('a8') -> 'job' as job union all select pg_temp.cancel('a9') -> 'job';
select is(
  (select array_agg(format('%s|%s|%s', job ->> 'address', coalesce(job ->> 'notes', 'null'), job ->> 'custom_fields'))
     from hidden),
  array['|null|{}', '|null|{}'],
  'Given a tech, when they close a job (done, and customer canceled), then the answer has the job with address "", notes null and custom fields empty, and the money as before'
);

select * from finish();
rollback;
