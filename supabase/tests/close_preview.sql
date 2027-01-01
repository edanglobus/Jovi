-- B90 acceptance: the close split preview reads the job's tech and percents and writes nothing.
-- Spec: agent-os/specs/2026-12-14-2105-close-split-preview
-- The API calls ledger.close_preview_view as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%); Ann (30%) and Dan
-- are its techs, Eve is a disabled tech, Hal only accepts offers. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000090a0', '+15550009010', now()),
  ('00000000-0000-0000-0000-0000000090a1', '+15550009011', now()),
  ('00000000-0000-0000-0000-0000000090a3', '+15550009013', now()),
  ('00000000-0000-0000-0000-0000000090a4', '+15550009014', now()),
  ('00000000-0000-0000-0000-0000000090a5', '+15550009015', now()),
  ('00000000-0000-0000-0000-0000000090b0', '+15550009020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000090a0', '+15550009010', 'Olive'),
  ('00000000-0000-0000-0000-0000000090a1', '+15550009011', 'Ann'),
  ('00000000-0000-0000-0000-0000000090a3', '+15550009013', 'Dan'),
  ('00000000-0000-0000-0000-0000000090a4', '+15550009014', 'Eve'),
  ('00000000-0000-0000-0000-0000000090a5', '+15550009015', 'Hal'),
  ('00000000-0000-0000-0000-0000000090b0', '+15550009020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000900a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000900b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000090ad', '00000000-0000-0000-0000-00000000900a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000090ae', '00000000-0000-0000-0000-00000000900a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000090af', '00000000-0000-0000-0000-00000000900a', 'helper', 'Helper'),
  ('00000000-0000-0000-0000-0000000090bd', '00000000-0000-0000-0000-00000000900b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000900a'::uuid, '00000000-0000-0000-0000-0000000090ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000900b', '00000000-0000-0000-0000-0000000090bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090af', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090a0', '00000000-0000-0000-0000-0000000090ad', null),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090a1', '00000000-0000-0000-0000-0000000090ae', 30),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090a3', '00000000-0000-0000-0000-0000000090ae', null),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090a4', '00000000-0000-0000-0000-0000000090ae', null),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090a5', '00000000-0000-0000-0000-0000000090af', null),
  ('00000000-0000-0000-0000-00000000900b', '00000000-0000-0000-0000-0000000090b0', '00000000-0000-0000-0000-0000000090bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000090e1', '00000000-0000-0000-0000-00000000900a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000090e3', '00000000-0000-0000-0000-00000000900b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000090f1', '00000000-0000-0000-0000-00000000900a', '+15551119222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000090f3', '00000000-0000-0000-0000-00000000900b', '+15553339444', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000090' || n)::uuid, '00000000-0000-0000-0000-00000000900a',
         '00000000-0000-0000-0000-0000000090f1', '00000000-0000-0000-0000-0000000090e1', '1 Main St',
         '00000000-0000-0000-0000-0000000090a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'd1', 'd2', 'd3']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000090c0', '00000000-0000-0000-0000-00000000900b', '00000000-0000-0000-0000-0000000090f3',
   '00000000-0000-0000-0000-0000000090e3', '9 Elm St', '00000000-0000-0000-0000-0000000090b0');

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
  select ('00000000-0000-0000-0000-0000000090' || n)::uuid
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

-- The preview of a Key Pro job as the current caller (plpgsql: resolved when it runs).
create function pg_temp.preview(n text, business uuid default '00000000-0000-0000-0000-00000000900a')
returns jsonb language plpgsql as $$
begin
  return ledger.close_preview_view(business, pg_temp.job(n));
end
$$;

-- What a write would leave behind, read as the database owner.
create function pg_temp.traces() returns jsonb language sql security definer as $$
  select jsonb_build_object(
    'entries', (select count(*) from ledger.entries),
    'keys', (select count(*) from platform.idempotency_keys),
    'audit', (select count(*) from audit.log),
    'parts', (select count(*) from jobs.job_parts),
    'c1', (select jsonb_build_object('status', status, 'amount_cents', amount_cents, 'closed_at', closed_at)
             from jobs.jobs where id = pg_temp.job('c1')))
$$;

-- c1 is Ann's arrived job; c2 new, c3 offered, c4 accepted, c5 on the way, c6 done, c7 canceled
-- (all Ann's but c2, c3); c8 Dan's arrived; c9 Ann's arrived and deleted; d1 Eve's arrived;
-- d2 Hal's arrived; c0 Bob's arrived in Bob Locks.
select pg_temp.walk('c1', '00000000-0000-0000-0000-0000000090a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c3', null, array['offered']);
select pg_temp.walk('c4', '00000000-0000-0000-0000-0000000090a1', array['accepted']);
select pg_temp.walk('c5', '00000000-0000-0000-0000-0000000090a1', array['accepted', 'on_the_way']);
select pg_temp.walk('c6', '00000000-0000-0000-0000-0000000090a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c7', '00000000-0000-0000-0000-0000000090a1', array['accepted']);
select pg_temp.walk('c8', '00000000-0000-0000-0000-0000000090a3', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c9', '00000000-0000-0000-0000-0000000090a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d1', '00000000-0000-0000-0000-0000000090a4', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('d2', '00000000-0000-0000-0000-0000000090a5', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('c0', '00000000-0000-0000-0000-0000000090b0', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a1');
select jobs.close_job('00000000-0000-0000-0000-00000000900a', pg_temp.job('c6'), 'done',
  jsonb_build_object('amount_cents', 10000, 'parts', '[]'::jsonb, 'payment_method', 'card', 'paid_to', 'business',
                     'tech_percent', 30, 'tech_share_cents', 3000, 'business_share_cents', 7000,
                     'balance_change_cents', 3000), null);
select jobs.close_job('00000000-0000-0000-0000-00000000900a', pg_temp.job('c7'), 'customer_canceled', null, 'No one home');
select pg_temp.as_owner();
update jobs.jobs set deleted_at = now() where id = pg_temp.job('c9');
update identity.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000090a4';

select has_function('ledger', 'close_preview_view', array['uuid', 'uuid'],
  'Given the preview, when the database is checked, then ledger.close_preview_view(business, job) exists');
select has_function('jobs', 'close_peek', array['uuid', 'uuid'],
  'Given the preview, when the database is checked, then the lock-free door jobs.close_peek(business, job) exists');

-- Reading

create temp table before_preview as select pg_temp.traces() as traces;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a1');
create temp table ann_preview as select pg_temp.preview('c1') as answer;
select pg_temp.as_owner();
select is(
  array[(select answer from ann_preview), pg_temp.traces()],
  array[jsonb_build_object('outcome', 'ready', 'tech_id', '00000000-0000-0000-0000-0000000090a1',
                           'tech_percent', 30, 'business_percent', 40, 'tech_owns', false, 'job_percent', null,
                           'job_type_percent', null, 'tax_basis_points', null, 'tech_shares_tax', false),
        (select traces from before_preview)],
  'Given the tech''s arrived job, when `ledger.close_preview_view` runs, then it answers ready with the tech and the percents, and writes nothing'
);

-- New and offered jobs have no tech yet, so the owner asks for those.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a0');
create temp table owner_not_arrived as select array[pg_temp.preview('c2') ->> 'outcome', pg_temp.preview('c3') ->> 'outcome'] as outcomes;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a1');
select is(
  (select outcomes from owner_not_arrived)
    || array[pg_temp.preview('c4') ->> 'outcome', pg_temp.preview('c5') ->> 'outcome',
             pg_temp.preview('c6') ->> 'outcome', pg_temp.preview('c7') ->> 'outcome'],
  array['illegal', 'illegal', 'ready', 'ready', 'illegal', 'illegal'],
  'Given the tech''s job that is accepted or on the way, when the preview is asked, then it is ready (B962); new, offered, done and canceled answer illegal'
);

-- Permissions

select is(
  array[pg_temp.preview('c8') ->> 'outcome', pg_temp.preview('c9') ->> 'outcome',
        jobs.close_view('00000000-0000-0000-0000-00000000900a', pg_temp.job('c0'), 'done') ->> 'outcome',
        pg_temp.preview('c0') ->> 'outcome',
        ledger.close_preview_view('00000000-0000-0000-0000-00000000900a',
                                  '00000000-0000-0000-0000-0000000090ff') ->> 'outcome'],
  array['not_found', 'not_found', 'not_found', 'not_found', 'not_found'],
  'Given a tech, when they ask for the preview of another tech''s job, a job of another business, a deleted job, or an unknown job in their own business, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a0');
select is(
  pg_temp.preview('c1'),
  jsonb_build_object('outcome', 'ready', 'tech_id', '00000000-0000-0000-0000-0000000090a1',
                     'tech_percent', 30, 'business_percent', 40, 'tech_owns', false, 'job_percent', null,
                     'job_type_percent', null, 'tax_basis_points', null, 'tech_shares_tax', false),
  'Given the owner and a tech''s arrived job, when the owner asks for the preview, then it uses that tech''s percent'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a5');
select ok(pg_temp.fails_with($q$select pg_temp.preview('d2')$q$, '42501'),
  'Given a caller without `job.close`, when they ask, then the database rejects it');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a4');
select ok(pg_temp.fails_with($q$select pg_temp.preview('d1')$q$, '42501'),
  'Given a disabled tech, when they ask, then the database rejects it');

select pg_temp.as_owner();
select is(
  (select array[status, coalesce(amount_cents::text, 'none')] from jobs.jobs where id = pg_temp.job('c1')),
  array['arrived', 'none'],
  'Given a preview, when it is answered, then the job is still arrived with no money'
);

-- An owner who does the job (B641, spec 2026-12-25-2300-owner-no-split)

select pg_temp.walk('d3', '00000000-0000-0000-0000-0000000090a0', array['accepted', 'on_the_way', 'arrived']);
update identity.memberships set tech_percent = 25 where user_id = '00000000-0000-0000-0000-0000000090a0';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000090a0');
select is(
  array[pg_temp.preview('d3'), jobs.close_view('00000000-0000-0000-0000-00000000900a', pg_temp.job('d3'), 'done')],
  array_fill(jsonb_build_object('outcome', 'ready', 'tech_id', '00000000-0000-0000-0000-0000000090a0',
                                'tech_percent', 25, 'business_percent', 40, 'tech_owns', true,
                                'job_percent', null, 'job_type_percent', null,
                                'tax_basis_points', null, 'tech_shares_tax', false), array[2]),
  'Given the owner on the job, when they preview or close it, then the answer says the tech owns the business'
);
select pg_temp.as_owner();
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090b0', '00000000-0000-0000-0000-0000000090ae', 25);
select is(
  identity.split_percents('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000090b0'),
  '{"tech_percent": 25, "business_percent": 40, "tech_owns": false, "tech_shares_tax": false}'::jsonb,
  'Given an owner of another business who is a tech here, then their percent counts as before'
);
update jobs.jobs set job_percent = 50, quoted_price_cents = 20000, scheduled_at = '2027-03-02 15:00+00'
 where id in (pg_temp.job('c1'), pg_temp.job('d3'));
select is(
  (select jsonb_object_agg(b.tech_id, b.job_percent)
     from jobs.booked_in('00000000-0000-0000-0000-00000000900a', '2027-03-01', '2027-04-01') b),
  '{"00000000-0000-0000-0000-0000000090a0": 0, "00000000-0000-0000-0000-0000000090a1": 50}'::jsonb,
  'Given a job percent of 50 on an owner''s and on a tech''s booked job, then it counts only for the tech'
);

-- No lock: a preview asked every few hundred ms must never queue behind or block a real close.

select ok(
  pg_get_functiondef('ledger.close_preview_view(uuid,uuid)'::regprocedure) ~* 'jobs\.close_peek\('
    and pg_get_functiondef('ledger.close_preview_view(uuid,uuid)'::regprocedure) !~* 'close_view|close_check|for\s+update'
    and pg_get_functiondef('jobs.close_peek(uuid,uuid)'::regprocedure) !~* 'for\s+(no\s+key\s+)?(update|share)|close_check|close_view',
  'Given the preview, when its functions are read, then it goes through jobs.close_peek and nothing in it locks the job row'
);

-- Grants

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'jobs.close_peek(uuid,uuid)'::regprocedure, 'EXECUTE')),
  '{}'::text[],
  'Given jobs.close_peek, when its grants are checked, then no role runs it (only the preview door does)'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'ledger.close_preview_view(uuid,uuid)'::regprocedure, 'EXECUTE')),
  array['jovi_api'],
  'Given the preview function, when its grants are checked, then only the API role runs it'
);

select * from finish();
rollback;
