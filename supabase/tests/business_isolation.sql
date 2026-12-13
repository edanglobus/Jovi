-- B05 acceptance: business isolation for every business table.
-- Spec: agent-os/specs/2026-12-13-0045-business-isolation
-- Tables are found from the catalog, so a new module's table is checked with no new test code.
-- A new business table only needs fixture rows of business A and B below.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Helpers, gone at rollback. Security invoker: they run as the role that calls them.
create schema isolation_test;
grant usage on schema isolation_test to authenticated, anon;

-- Every table that holds business data: a business_id column, or the businesses table itself.
-- PL/pgSQL so it is never inlined: callers' checks must only see this list.
create function isolation_test.business_tables() returns setof regclass
language plpgsql stable as $$
begin
  return query
  select c.oid::regclass
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where c.relkind in ('r', 'p')
     and n.nspname not in ('pg_catalog', 'information_schema', 'isolation_test')
     and (exists (select 1 from pg_attribute a
                   where a.attrelid = c.oid and a.attname = 'business_id' and not a.attisdropped)
          or c.oid = 'identity.businesses'::regclass)
   order by 1;
end
$$;

create function isolation_test.business_column(t regclass) returns text
language sql immutable as $$
  select case when t = 'identity.businesses'::regclass then 'id' else 'business_id' end
$$;

-- Tables where the caller sees a row whose business is not `mine` (null: any row is foreign).
-- A table the caller may not read at all is isolated.
create function isolation_test.foreign_rows_seen(mine uuid) returns text[]
language plpgsql as $$
declare
  t regclass;
  seen int;
  found text[] := '{}';
begin
  for t in select isolation_test.business_tables() loop
    begin
      execute format('select count(*) from %s where %I is distinct from $1', t,
                     isolation_test.business_column(t))
        into seen using mine;
      if seen > 0 then found := found || t::text; end if;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
  return found;
end
$$;

-- Tables where an update or delete of `theirs` rows changed something.
create function isolation_test.foreign_rows_changed(theirs uuid) returns text[]
language plpgsql as $$
declare
  t regclass;
  col text;
  changed int;
  found text[] := '{}';
begin
  for t in select isolation_test.business_tables() loop
    col := isolation_test.business_column(t);
    begin
      execute format('update %s set %I = %I where %I = $1', t, col, col, col) using theirs;
      get diagnostics changed = row_count;
      if changed > 0 then found := found || (t::text || ' update'); end if;
    exception when insufficient_privilege then
      null;
    end;
    begin
      execute format('delete from %s where %I = $1', t, col) using theirs;
      get diagnostics changed = row_count;
      if changed > 0 then found := found || (t::text || ' delete'); end if;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
  return found;
end
$$;

-- True when the table holds a row of the business. Runs as the owner, for fixture checks.
create function isolation_test.has_rows(t regclass, business uuid) returns boolean
language plpgsql as $$
declare
  found boolean;
begin
  execute format('select exists (select 1 from %s where %I = $1)', t,
                 isolation_test.business_column(t))
    into found using business;
  return found;
end
$$;

grant execute on all functions in schema isolation_test to authenticated, anon;

-- Fixtures, written as the database owner. Business A: owner Olive, tech Ann.
-- Business B: owner Bob. Nia is signed in but in no business.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010'),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011'),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020'),
  ('00000000-0000-0000-0000-0000000000c0', '+15550000030');
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000000a0', '+15550000010', 'Olive'),
  ('00000000-0000-0000-0000-0000000000a1', '+15550000011', 'Ann'),
  ('00000000-0000-0000-0000-0000000000b0', '+15550000020', 'Bob'),
  ('00000000-0000-0000-0000-0000000000c0', '+15550000030', 'Nia');
insert into identity.businesses (id, name, phone, time_zone) values
  ('00000000-0000-0000-0000-00000000000a', 'A Locks', '+15551110000', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000000b', 'B Locks', '+15552220000', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', 'technician', 'Tech'),
  ('00000000-0000-0000-0000-0000000000bd', '00000000-0000-0000-0000-00000000000b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000ad', null),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ae', 35),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-0000000000bd', null);
-- audit.log gets its rows of A and B from the audit triggers on the inserts above.

-- Coverage

select is(
  (select coalesce(array_agg(t::text order by t::text), '{}')
     from isolation_test.business_tables() t
    where not isolation_test.has_rows(t, '00000000-0000-0000-0000-00000000000a')
       or not isolation_test.has_rows(t, '00000000-0000-0000-0000-00000000000b')),
  '{}'::text[],
  'Given every business table, when its fixtures are checked, then it has rows of business A and business B'
);

select is(
  (select coalesce(array_agg(t::text order by t::text), '{}')
     from isolation_test.business_tables() t
     join pg_class c on c.oid = t
    where not c.relrowsecurity),
  '{}'::text[],
  'Given every business table, when it is checked, then row level security is on'
);

select is(
  (select coalesce(array_agg(format('%s %s', t, r) order by 1), '{}')
     from isolation_test.business_tables() t
    cross join (values ('authenticated'), ('anon')) roles(r)
    where has_table_privilege(r, t, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')),
  '{}'::text[],
  'Given every business table, when its grants are checked, then signed-in users and anon can only read it'
);

-- Permissions

-- The API sets the caller's token on its DB session; these are the claims the token hook writes.
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a0',
  'business_id', '00000000-0000-0000-0000-00000000000a',
  'permissions', (select json_agg(key) from identity.permissions))::text, true);
set local role authenticated;
select is(isolation_test.foreign_rows_seen('00000000-0000-0000-0000-00000000000a'), '{}'::text[],
  'Given an owner of business A with their token, when they read every business table, then they get no row of business B');
select is(isolation_test.foreign_rows_changed('00000000-0000-0000-0000-00000000000b'), '{}'::text[],
  'Given an owner of business A with their token, when they update or delete rows of business B in every business table, then no row changes');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","business_id":"00000000-0000-0000-0000-00000000000a","permissions":["job.accept"]}',
  true);
set local role authenticated;
select is(isolation_test.foreign_rows_seen('00000000-0000-0000-0000-00000000000a'), '{}'::text[],
  'Given a tech of business A with their token, when they read every business table, then they get no row of business B');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c0"}', true);
set local role authenticated;
select is(isolation_test.foreign_rows_seen(null), '{}'::text[],
  'Given a signed-in user whose token has no business, when they read every business table, then they get no rows of a business they are not in');
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
select is(isolation_test.foreign_rows_seen(null), '{}'::text[],
  'Given the anon role, when it reads every business table, then it gets no rows');
reset role;

-- The owner's update and delete above changed nothing: B's rows are all still there.
select is(
  (select coalesce(array_agg(t::text order by t::text), '{}')
     from isolation_test.business_tables() t
    where not isolation_test.has_rows(t, '00000000-0000-0000-0000-00000000000b')),
  '{}'::text[],
  'Given an owner of business A with their token, when they update or delete rows of business B in every business table, then no row changes (rows of B kept)'
);

-- Permission matrix (product-spec 8.6): each action row and the permission keys that guard it.
-- Who holds a key is a role's choice; the keys themselves must match the catalog both ways.
select set_eq(
  $$select key from identity.permissions$$,
  $$select key from (values
      ('Create and assign jobs', 'job.create'), ('Create and assign jobs', 'job.assign'),
      ('See jobs (all)', 'job.view_all'),
      ('Accept, statuses, close', 'job.accept'), ('Accept, statuses, close', 'job.update_status'),
      ('Accept, statuses, close', 'job.close'),
      ('Edit amount after close', 'job.change_amount_after_close'),
      ('Cancel job', 'job.cancel'),
      ('See customer details', 'customer.view'),
      ('Balances and settlements', 'balance.view_all'), ('Balances and settlements', 'settlement.manage'),
      ('Monthly analytics', 'analytics.view_all'),
      ('Export to Excel', 'export.run'),
      ('Import from Excel', 'import.run'),
      ('Manage techs and split percents', 'team.manage'),
      ('Business settings, permissions', 'business.manage')) matrix(action, key)$$,
  'Given the permission matrix, when the permission catalog is read, then every action row has its keys and the catalog has no other key'
);

select * from finish();
rollback;
