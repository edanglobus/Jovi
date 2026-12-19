-- B176 acceptance: schema rules read from the catalog, so a new table is checked with no new test code.
-- Spec: agent-os/specs/2026-12-15-1110-db-ci-check
-- Each check returns every offender, so a failure lists them all in the CI log. Each check is
-- also proven on a temporary bad table or policy in its own schema; all of it rolls back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

create schema schema_rules_test;

-- Schemas the app owns: all but Postgres, Supabase (or its stub) and this test's own.
create function schema_rules_test.app_schemas() returns name[]
language sql stable as $$
  select coalesce(array_agg(n.nspname order by n.nspname), '{}')
    from pg_namespace n
   where n.nspname not in ('information_schema', 'auth', 'storage', 'cron', 'extensions', 'public',
                           'schema_rules_test', 'schema_rules_bad')
     and n.nspname !~ '^pg_'
$$;

-- Key columns of an index, in order, 1-based (expression columns are 0). Partial indexes count
-- only when the condition is `deleted_at is null`: every read hides soft-deleted rows.
create function schema_rules_test.usable_indexes()
returns table (table_oid oid, key_columns int2[])
language sql stable as $$
  select i.indrelid, (string_to_array(i.indkey::text, ' ')::int2[])[1:i.indnkeyatts]
    from pg_index i
   where i.indisvalid
     and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) = '(deleted_at IS NULL)')
$$;

-- Check 1: tables with a business_id column and no usable index that starts with it.
create function schema_rules_test.business_id_not_first(schemas name[]) returns text[]
language sql stable as $$
  select coalesce(array_agg(c.oid::regclass::text order by c.oid::regclass::text), '{}')
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'business_id' and not a.attisdropped
   where c.relkind in ('r', 'p')
     and n.nspname = any (schemas)
     and not exists (select 1 from schema_rules_test.usable_indexes() u
                      where u.table_oid = c.oid and u.key_columns[1] = a.attnum)
$$;

-- Check 2: foreign keys with no usable index whose first N columns are the key's N columns.
create function schema_rules_test.unindexed_foreign_keys(schemas name[]) returns text[]
language sql stable as $$
  select coalesce(array_agg(k.name order by k.name), '{}')
    from (
      select format('%s: %s', f.conrelid::regclass,
                    (select string_agg(a.attname, ', ' order by k.ord)
                       from unnest(f.conkey) with ordinality k(attnum, ord)
                       join pg_attribute a on a.attrelid = f.conrelid and a.attnum = k.attnum)) as name
        from pg_constraint f
        join pg_class c on c.oid = f.conrelid
        join pg_namespace n on n.oid = c.relnamespace
       where f.contype = 'f'
         and n.nspname = any (schemas)
         and not exists (
               select 1 from schema_rules_test.usable_indexes() u
                where u.table_oid = f.conrelid
                  and cardinality(u.key_columns) >= cardinality(f.conkey)
                  and u.key_columns[1:cardinality(f.conkey)] @> f.conkey
                  and u.key_columns[1:cardinality(f.conkey)] <@ f.conkey)
    ) k
$$;

-- Check 3: policies that call a caller function outside `(select ...)`, so it runs per row.
-- Wrapped calls deparse as `( SELECT auth.uid() AS uid)`; strip those, then look for any left.
-- Accepted: `( SELECT fn(...) AS x)` (alias optional), alone or inside a cast such as
-- `= ANY (( SELECT platform.my_business_ids_with('k') AS x)::uuid[])`. Arguments must have no
-- nested parentheses; anything else counts as unwrapped.
create function schema_rules_test.unwrapped_policy_calls(schemas name[]) returns text[]
language sql stable as $$
  with calls as (
    select '(auth\.(uid|jwt)|platform\.(current_user_id|my_business_ids_with|my_business_ids))\([^()]*\)' as fn
  )
  select coalesce(array_agg(format('%I.%I: %s', p.schemaname, p.tablename, p.policyname)
                            order by p.schemaname, p.tablename, p.policyname), '{}')
    from pg_policies p, calls
   where p.schemaname = any (schemas)
     and regexp_replace(concat_ws(' ', p.qual, p.with_check),
                        '\(\s*SELECT\s+' || calls.fn || '(\s+AS\s+\w+)?\s*\)', '', 'gi')
         ~* calls.fn
$$;

-- Check 4 (B206): plain non-unique indexes whose key columns are the leading columns (same order,
-- sort, operator class and collation) of another plain btree index on the same table. Partial
-- twins are a judgment (does a read rely on the condition?), so they are listed by hand in specs.
create function schema_rules_test.prefix_copy_indexes(schemas name[]) returns text[]
language sql stable as $$
  with plain as (
    select i.indexrelid, i.indrelid, i.indisunique, i.indnkeyatts as n,
           (string_to_array(i.indkey::text, ' ')::int2[])[1:i.indnkeyatts] as cols,
           (string_to_array(i.indclass::text, ' ')::oid[])[1:i.indnkeyatts] as opclasses,
           (string_to_array(i.indoption::text, ' ')::int2[])[1:i.indnkeyatts] as sorts,
           (string_to_array(i.indcollation::text, ' ')::oid[])[1:i.indnkeyatts] as collations
      from pg_index i
      join pg_class ic on ic.oid = i.indexrelid
      join pg_am am on am.oid = ic.relam and am.amname = 'btree'
      join pg_class c on c.oid = i.indrelid
      join pg_namespace ns on ns.oid = c.relnamespace
     where ns.nspname = any (schemas)
       and i.indisvalid
       and i.indpred is null
       and i.indexprs is null
  )
  select coalesce(array_agg(distinct s.indexrelid::regclass::text), '{}')
    from plain s
    join plain l on l.indrelid = s.indrelid and l.indexrelid <> s.indexrelid and l.n >= s.n
   where not s.indisunique
     and not exists (select 1 from pg_constraint k where k.conindid = s.indexrelid)
     and l.cols[1:s.n] = s.cols
     and l.opclasses[1:s.n] = s.opclasses
     and l.sorts[1:s.n] = s.sorts
     and l.collations[1:s.n] = s.collations
$$;

-- Every schema with policies, bar cron (Supabase's own tables are checked too).
create function schema_rules_test.policy_schemas() returns name[]
language sql stable as $$
  select coalesce(array_agg(distinct schemaname), '{}') from pg_policies
   where schemaname not in ('cron', 'schema_rules_test', 'schema_rules_bad')
$$;

select is(
  schema_rules_test.business_id_not_first(schema_rules_test.app_schemas()),
  '{}'::text[],
  'Given every migration applied, when the check reads the catalog, then each table with a `business_id` column has an index that starts with `business_id`'
);

select is(
  schema_rules_test.unindexed_foreign_keys(schema_rules_test.app_schemas()),
  '{}'::text[],
  'Given every migration applied, when the check reads the catalog, then each foreign key has an index whose first columns are the key''s columns'
);

select is(
  schema_rules_test.unwrapped_policy_calls(schema_rules_test.policy_schemas()),
  '{}'::text[],
  'Given every migration applied, when the check reads the catalog, then no RLS policy calls `auth.uid()`, `auth.jwt()`, `platform.current_user_id()`, `platform.my_business_ids()` or `platform.my_business_ids_with()` outside a `select`'
);

select is(
  schema_rules_test.prefix_copy_indexes(schema_rules_test.app_schemas()),
  '{}'::text[],
  'Given the merged schema, when the schema rules run, then no plain non-unique index is a leading prefix of another plain index on the same table'
);

-- Bad tables and policies, only in their own schema, so the checks above never see them.
create schema schema_rules_bad;
create table schema_rules_bad.parents (id uuid primary key);
-- business_id indexed only second: check 1 names it.
create table schema_rules_bad.no_business_index (id uuid primary key, business_id uuid, name text);
create index on schema_rules_bad.no_business_index (name, business_id);
-- Two foreign keys, one single and one composite, no index: check 2 names both.
create table schema_rules_bad.no_key_index (
  id uuid primary key,
  parent_id uuid references schema_rules_bad.parents (id),
  business_id uuid,
  other_id uuid,
  unique (business_id, id),
  foreign key (business_id, other_id) references schema_rules_bad.no_key_index (business_id, id)
);
-- Indexes partial on something else: neither check counts them.
create table schema_rules_bad.partial_other (
  id uuid primary key,
  business_id uuid,
  parent_id uuid references schema_rules_bad.parents (id),
  archived boolean
);
create index on schema_rules_bad.partial_other (business_id) where not archived;
create index on schema_rules_bad.partial_other (parent_id) where not archived;
-- Indexes partial on `deleted_at is null`: both checks count them.
create table schema_rules_bad.partial_deleted (
  id uuid primary key,
  business_id uuid,
  parent_id uuid references schema_rules_bad.parents (id),
  deleted_at timestamptz
);
create index on schema_rules_bad.partial_deleted (business_id) where deleted_at is null;
create index on schema_rules_bad.partial_deleted (parent_id) where deleted_at is null;
-- One policy calls auth.uid() per row, the other wraps it.
create table schema_rules_bad.owned (id uuid primary key, owner_id uuid);
alter table schema_rules_bad.owned enable row level security;
create policy owned_per_row on schema_rules_bad.owned for select using (owner_id = auth.uid());
create policy owned_once on schema_rules_bad.owned for select using (owner_id = (select auth.uid()));

select is(
  array_remove(schema_rules_test.business_id_not_first('{schema_rules_bad}'), 'schema_rules_bad.partial_other'),
  '{schema_rules_bad.no_business_index}'::text[],
  'Given a table with `business_id` and no index that starts with it, when the business_id check runs on it, then it names that table'
);

select is(
  array(select k from unnest(schema_rules_test.unindexed_foreign_keys('{schema_rules_bad}')) k
         where k like 'schema_rules_bad.no_key_index:%'),
  '{"schema_rules_bad.no_key_index: business_id, other_id","schema_rules_bad.no_key_index: parent_id"}'::text[],
  'Given a foreign key with no index, when the foreign key check runs on it, then it names that table and columns'
);

select is(
  array(select k from unnest(schema_rules_test.business_id_not_first('{schema_rules_bad}')
                             || schema_rules_test.unindexed_foreign_keys('{schema_rules_bad}')) k
         where k like 'schema_rules_bad.partial%'
         order by k),
  '{schema_rules_bad.partial_other,"schema_rules_bad.partial_other: parent_id"}'::text[],
  'Given an index that is partial on anything but `deleted_at is null`, when the checks run, then it does not count'
);

select is(
  schema_rules_test.unwrapped_policy_calls('{schema_rules_bad}'),
  '{"schema_rules_bad.owned: owned_per_row"}'::text[],
  'Given a policy using `auth.uid()` without `select`, when the RLS check runs on it, then it names that table and policy'
);

-- Check 4 on temporary tables: a plain (a) copy of (a, b) is named; a unique (a) is not.
create table schema_rules_bad.prefix_plain (a uuid, b uuid);
create index prefix_plain_a on schema_rules_bad.prefix_plain (a);
create index prefix_plain_a_b on schema_rules_bad.prefix_plain (a, b);
create table schema_rules_bad.prefix_unique (a uuid, b uuid);
create unique index prefix_unique_a on schema_rules_bad.prefix_unique (a);
create index prefix_unique_a_b on schema_rules_bad.prefix_unique (a, b);

select is(
  array(select k from unnest(schema_rules_test.prefix_copy_indexes('{schema_rules_bad}')) k
         where k like 'schema_rules_bad.prefix_plain%'),
  '{schema_rules_bad.prefix_plain_a}'::text[],
  'Given a temporary table with a plain index on `(a)` and another on `(a, b)`, when the check runs on it, then it names the `(a)` index'
);

select is(
  array(select k from unnest(schema_rules_test.prefix_copy_indexes('{schema_rules_bad}')) k
         where k like 'schema_rules_bad.prefix_unique%'),
  '{}'::text[],
  'Given a temporary table with a unique index on `(a)` and a plain one on `(a, b)`, when the check runs on it, then it names nothing'
);

-- Repeats part of the B176 check below on purpose: B206's acceptance line needs its own words.
select is(
  schema_rules_test.business_id_not_first(schema_rules_test.app_schemas())
    || schema_rules_test.unindexed_foreign_keys(schema_rules_test.app_schemas()),
  '{}'::text[],
  'Given the drops, when the B176 schema rules run, then every `business_id` and foreign key check still passes'
);

select is(
  schema_rules_test.business_id_not_first(schema_rules_test.app_schemas())
    || schema_rules_test.unindexed_foreign_keys(schema_rules_test.app_schemas())
    || schema_rules_test.unwrapped_policy_calls(schema_rules_test.policy_schemas()),
  '{}'::text[],
  'Given today''s schema, when the fix migration runs, then the three schema rules pass'
);

select * from finish();
rollback;
