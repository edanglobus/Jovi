-- B40 acceptance: per-key list helper, policies on big tables, token size cap.
-- Spec: agent-os/specs/2026-12-14-1845-record-checks
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Fixtures. Max owns A and is a tech in C. Dee is a disabled tech in A. Ann is a tech in A (no
-- job.view_all). Tim is in 21 businesses, Una in 20.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a4', '+15550004004', now()),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004001', now()),
  ('00000000-0000-0000-0000-0000000040a2', '+15550004002', now()),
  ('00000000-0000-0000-0000-0000000040a9', '+15550004009', now()),
  ('00000000-0000-0000-0000-0000000040aa', '+15550004010', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a4', '+15550004004', 'Max'),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004001', 'Ann'),
  ('00000000-0000-0000-0000-0000000040a2', '+15550004002', 'Dee'),
  ('00000000-0000-0000-0000-0000000040a9', '+15550004009', 'Tim'),
  ('00000000-0000-0000-0000-0000000040aa', '+15550004010', 'Una');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000040a', 'A Locks', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000040c', 'C Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000040ad', '00000000-0000-0000-0000-00000000040a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000040ae', '00000000-0000-0000-0000-00000000040a', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000040ce', '00000000-0000-0000-0000-00000000040c', 'technician', 'Tech');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000040a', '00000000-0000-0000-0000-0000000040ad', 'job.view_all'),
  ('00000000-0000-0000-0000-00000000040a', '00000000-0000-0000-0000-0000000040ad', 'team.manage'),
  ('00000000-0000-0000-0000-00000000040a', '00000000-0000-0000-0000-0000000040ae', 'job.accept'),
  ('00000000-0000-0000-0000-00000000040c', '00000000-0000-0000-0000-0000000040ce', 'job.accept');
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  ('00000000-0000-0000-0000-00000000040a', '00000000-0000-0000-0000-0000000040a4', '00000000-0000-0000-0000-0000000040ad', null, true),
  ('00000000-0000-0000-0000-00000000040c', '00000000-0000-0000-0000-0000000040a4', '00000000-0000-0000-0000-0000000040ce', 35, true),
  ('00000000-0000-0000-0000-00000000040a', '00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-0000000040ae', 35, true),
  ('00000000-0000-0000-0000-00000000040a', '00000000-0000-0000-0000-0000000040a2', '00000000-0000-0000-0000-0000000040ae', 35, false);

-- Tim: 21 businesses, memberships made one minute apart, so "oldest first" is the index order.
-- Una: the first 20 of the same shape.
create function pg_temp.many(person uuid, count int, prefix text) returns void language plpgsql as $$
declare
  biz uuid;
  role uuid;
begin
  for i in 1..count loop
    biz := (prefix || lpad(i::text, 4, '0'))::uuid;
    role := (prefix || lpad((i + 5000)::text, 4, '0'))::uuid;
    insert into identity.businesses (id, name, time_zone) values (biz, 'Shop ' || i, 'America/Chicago');
    insert into identity.roles (id, business_id, key, name) values (role, biz, 'technician', 'Tech');
    insert into identity.role_permissions (business_id, role_id, permission_key) values (biz, role, 'job.accept');
    insert into identity.memberships (business_id, user_id, role_id, tech_percent, created_at)
      values (biz, person, role, 35, timestamptz '2026-01-01 00:00:00+00' + i * interval '1 minute');
  end loop;
end
$$;
select pg_temp.many('00000000-0000-0000-0000-0000000040a9', 21, '00000000-0000-0000-0000-00000040');
select pg_temp.many('00000000-0000-0000-0000-0000000040aa', 20, '00000000-0000-0000-0000-00000041');

create function pg_temp.as_user(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

-- The helper

select pg_temp.as_user('00000000-0000-0000-0000-0000000040a4');
select results_eq(
  $$select platform.my_business_ids_with('job.view_all'), platform.my_business_ids_with('job.accept')$$,
  $$select array['00000000-0000-0000-0000-00000000040a']::uuid[], array['00000000-0000-0000-0000-00000000040c']::uuid[]$$,
  'Given a person who holds job.view_all in A and job.accept in C, when they ask for the businesses with each key, then they get A for the first and C for the second'
);
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000040a1');
select is(platform.my_business_ids_with('job.view_all'), '{}'::uuid[],
  'Given a tech whose role lacks the key, when they ask, then the list is empty');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000040a2');
select is(platform.my_business_ids_with('job.accept'), '{}'::uuid[],
  'Given a person whose membership is disabled, when they ask for a key their role holds, then the list is empty');
reset role;

-- For each person, the helper and can() must answer the same for every business and key.
-- The pairs are listed as the owner, because RLS would hide other businesses from the caller.
create temp table pairs as
  select b.id business, p.key from identity.businesses b cross join identity.permissions p;
grant select on pairs to authenticated;
create function pg_temp.disagreements() returns bigint language sql as $$
  select count(*) from pairs
   where (business = any (platform.my_business_ids_with(key))) is distinct from platform.can(business, key)
$$;
grant execute on function pg_temp.disagreements() to authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000040a4');
create temp table disagree as select 'max' who, pg_temp.disagreements() n;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000040a1');
insert into disagree select 'ann', pg_temp.disagreements();
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000040a2');
insert into disagree select 'dee', pg_temp.disagreements();
reset role;
select is((select sum(n) from disagree), 0::numeric,
  'Given every business and key in the fixtures, when the helper and platform.can answer for three people, then they agree');

set local role anon;
select throws_ok($$select platform.my_business_ids_with('job.view_all')$$, '42501', null,
  'Given anon, when it calls the helper, then it is denied');
reset role;

select is(
  (select coalesce(array_agg(schemaname || '.' || tablename || ':' || policyname order by 1), '{}')
     from pg_policies
    where (schemaname, tablename) in (('jobs', 'jobs'), ('jobs', 'job_events'), ('jobs', 'job_parts'),
            ('ledger', 'entries'), ('ledger', 'settlements'), ('customers', 'customers'),
            ('dispatch', 'job_offers'))
      and coalesce(qual, '') like '%platform.can(%'),
  '{}'::text[],
  'Given the policies on jobs, job events, job parts, ledger entries, settlements, customers and job offers, when they are read from the catalog, then none calls platform.can per row'
);
select is(
  (select count(*)::int from pg_policies
    where (schemaname, tablename) in (('jobs', 'jobs'), ('jobs', 'job_events'), ('jobs', 'job_parts'),
            ('ledger', 'entries'), ('ledger', 'settlements'), ('customers', 'customers'),
            ('dispatch', 'job_offers'))
      and qual like '%my_business_ids_with%'),
  7,
  'Given those seven tables, when their policies are read, then each one that asks for an action uses the per-key list');

-- Token size

create function pg_temp.token_businesses(person uuid) returns jsonb language sql as $$
  select identity.custom_access_token_hook(
    jsonb_build_object('user_id', person, 'claims', '{}'::jsonb)) -> 'claims' -> 'businesses'
$$;
select results_eq(
  $$select (select count(*)::int from jsonb_object_keys(pg_temp.token_businesses('00000000-0000-0000-0000-0000000040a9'))),
           pg_temp.token_businesses('00000000-0000-0000-0000-0000000040a9') ? '00000000-0000-0000-0000-000000400001',
           pg_temp.token_businesses('00000000-0000-0000-0000-0000000040a9') ? '00000000-0000-0000-0000-000000400021'$$,
  $$values (20, true, false)$$,
  'Given a person in 21 businesses, when the token hook runs, then businesses holds the 20 oldest memberships'
);
select is(
  (select count(*)::int from jsonb_object_keys(pg_temp.token_businesses('00000000-0000-0000-0000-0000000040aa'))), 20,
  'Given a person in 20 businesses, when the hook runs, then every business is in the token');

select * from finish();
rollback;
