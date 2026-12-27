-- B142 acceptance: ledger lines answer the job type name.
-- Spec: agent-os/specs/2026-12-15-0142-ledger-line-labels
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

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
  ('00000000-0000-0000-0000-0000000041e2', '00000000-0000-0000-0000-00000000410a', 'repair', 'Repair', 'wrench', 45),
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


-- c1 Ann (Repair): closed, then corrected. c2 Ann (Repair): closed, its type deleted after.
-- c3 Dan (Car lockout): closed. c0 is Bob's, in another business.
update jobs.jobs set job_type_id = '00000000-0000-0000-0000-0000000041e2' where id in (pg_temp.job('c1'), pg_temp.job('c2'));
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000041a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2']) n;
select pg_temp.walk('c3', '00000000-0000-0000-0000-0000000041a3', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c1'), 'done', pg_temp.money(20000, '[]', 'cash', 'tech', 30, 6000, 14000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c2'), 'done', pg_temp.money(10000, '[]', 'card', 'business', 30, 3000, 7000), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c3'), 'done', pg_temp.money(5000, '[]', 'cash', 'tech', 40, 2000, 3000), null);
select jobs.correct_amount(pg_temp.key_pro(), pg_temp.job('c1'),
  jsonb_build_object('amount_cents', 30000, 'tech_share_cents', 9000, 'business_share_cents', 21000, 'balance_change_cents', -21000,
                     'reason', 'Price fixed'));
select pg_temp.as_owner();
update jobs.job_types set deleted_at = now() where id = '00000000-0000-0000-0000-0000000041e2';

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
create temp table ann_lines as
  select ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a1', null, null, 25) as page;
select pg_temp.as_owner();

select is(
  (select e ->> 'job_type_name' from ann_lines, jsonb_array_elements(page -> 'entries') e
    where (e ->> 'job_id')::uuid = pg_temp.job('c1') and e ->> 'kind' = 'job'),
  'Repair',
  'Given a tech''s job entry, when they list their lines, then the entry answers job_type_name with the job''s type name'
);
select is(
  (select jsonb_agg(e ->> 'job_type_name') from ann_lines, jsonb_array_elements(page -> 'entries') e where e ->> 'kind' = 'correction'),
  '["Repair"]'::jsonb,
  'Given a correction entry, when it is listed, then it answers the same job''s type name'
);
select is(
  jobs.type_name(pg_temp.key_pro(), '00000000-0000-0000-0000-00000000dead'::uuid), null,
  'Given a job that is not in the business, when its type name is read, then it is null'
);
select is(
  (select e ->> 'job_type_name' from ann_lines, jsonb_array_elements(page -> 'entries') e
    where (e ->> 'job_id')::uuid = pg_temp.job('c2')),
  'Repair',
  'Given a job whose type was deleted after the close, when its entry is listed, then it still answers the type name'
);
select is(
  (select array_agg(distinct k order by k) from ann_lines, jsonb_array_elements(page -> 'entries') e, jsonb_object_keys(e) k),
  array['cents', 'created_at', 'created_by', 'id', 'job_id', 'job_number', 'job_type_name', 'kind', 'pay', 'reason', 'tech_id'],
  'Given a listed entry, when it answers, then it holds no customer name, phone or address'
);

-- Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (3)
select is(
  (select count(*) from ann_lines, jsonb_array_elements(page -> 'entries') e
     join jobs.jobs j on j.id = (e ->> 'job_id')::uuid where (e ->> 'job_number')::int = j.number),
  3::bigint,
  'Given a line with a job, when it is listed, then it answers the job''s number'
);
select is(
  (select e -> 'pay' from ann_lines, jsonb_array_elements(page -> 'entries') e
    where (e ->> 'job_id')::uuid = pg_temp.job('c2')),
  '{"paid_to": "business", "payment_method": "card", "paid_cents": 10000, "tech_share_cents": 3000}'::jsonb,
  'Given a job line, when it is listed, then it answers what was paid, to whom, how, and what the tech keeps'
);
select is(
  (select jsonb_agg(e -> 'pay') from ann_lines, jsonb_array_elements(page -> 'entries') e
    where (e ->> 'job_id')::uuid = pg_temp.job('c1')),
  '[null, null]'::jsonb,
  'Given a job whose amount was corrected, when its lines are listed, then neither answers a pay that does not add up to it'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
select is(
  ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a3', null, null, 25),
  '{"outcome": "not_found"}'::jsonb,
  'Given a tech without balance.view_all, when they ask another tech''s lines, then the answer is not found with no type names'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a0');
select is(
  jsonb_path_query_array(ledger.entries_page(pg_temp.key_pro(), '00000000-0000-0000-0000-0000000041a3', null, null, 25), '$.entries[*].job_type_name'),
  '["Car lockout"]'::jsonb,
  'Given someone who sees every balance, when they list a tech''s lines, then each entry answers its type name'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000041a1');
select ok(
  pg_temp.fails_with($q$select ledger.entries_page('00000000-0000-0000-0000-00000000410b', '00000000-0000-0000-0000-0000000041a1', null, null, 25)$q$, '42501'),
  'Given a person in business A, when they ask business B''s lines, then the database refuses and gives no type names'
);
select pg_temp.as_owner();
select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['jobs.type_name(uuid,uuid)', 'jobs.line_job(uuid,uuid)', 'ledger.entries_page(uuid,uuid,timestamptz,uuid,integer)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f like 'ledger.entries_page%')),
  '{}'::text[],
  'Given the new and replaced functions, when their grants are checked, then only the API role runs entries_page and nobody runs jobs.type_name or jobs.line_job'
);

select * from finish();
rollback;
