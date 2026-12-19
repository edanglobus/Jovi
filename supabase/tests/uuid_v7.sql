-- B184 acceptance: new ids are UUIDv7 (platform.uuid_v7() and the id defaults).
-- Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids
-- The maker is called through pg_temp.v7(), which answers null while the function is missing,
-- so each line fails on its own instead of the first call stopping the file.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000184' || tag)::uuid
$$;

create function pg_temp.v7() returns uuid language plpgsql volatile as $$
declare
  made uuid;
begin
  if to_regprocedure('platform.uuid_v7()') is null then
    return null;
  end if;
  execute 'select platform.uuid_v7()' into made;
  return made;
end
$$;

-- Version nibble 7 and variant bits 10 (the 17th hex digit is 8, 9, a or b).
create function pg_temp.is_v7(value uuid) returns boolean language sql immutable as $$
  select coalesce(
    substr(value::text, 15, 1) = '7' and substr(value::text, 20, 1) in ('8', '9', 'a', 'b'),
    false)
$$;

-- The first 48 bits as ms since 1970.
create function pg_temp.ms_of(value uuid) returns bigint language sql immutable as $$
  select ('x' || substr(replace(value::text, '-', ''), 1, 12))::bit(48)::bigint
$$;

create function pg_temp.later_sorts_after() returns boolean language plpgsql volatile as $$
declare
  first_id uuid := pg_temp.v7();
  second_id uuid;
begin
  perform pg_sleep(0.002);
  second_id := pg_temp.v7();
  return coalesce(second_id > first_id, false);
end
$$;

-- Fixtures, written as the database owner: one business for the job type.
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York');

select ok(
  pg_temp.is_v7(pg_temp.v7()),
  'Given the function, when it is called, then the result has version 7 and variant bits 10'
);

select ok(
  coalesce(
    abs(pg_temp.ms_of(pg_temp.v7()) - (extract(epoch from clock_timestamp()) * 1000)::bigint) < 1000,
    false),
  'Given the function, when it is called, then the time in its first 48 bits is within 1 second of clock_timestamp()'
);

select ok(
  pg_temp.later_sorts_after(),
  'Given two calls 2 ms apart, when the results are compared, then the second sorts after the first'
);

select is(
  (select count(distinct pg_temp.v7()) from generate_series(1, 1000)),
  1000::bigint,
  'Given 1000 calls in one statement, when they are counted, then all 1000 are different'
);

select is(
  case when to_regprocedure('platform.uuid_v7()') is not null then array[
    has_function_privilege('authenticated', 'platform.uuid_v7()', 'execute'),
    has_function_privilege('service_role', 'platform.uuid_v7()', 'execute'),
    has_function_privilege('jovi_api', 'platform.uuid_v7()', 'execute'),
    has_function_privilege('anon', 'platform.uuid_v7()', 'execute')
  ] end,
  array[true, true, true, false],
  'Given the roles authenticated, service_role and jovi_api, when execute rights are read, then each may call the function and anon may not'
);

select is(
  (select coalesce(array_agg(format('%I.%I = %s', n.nspname, c.relname,
                                    pg_get_expr(d.adbin, d.adrelid))
                             order by n.nspname, c.relname), '{}')
     from pg_attribute a
     join pg_class c on c.oid = a.attrelid
     join pg_namespace n on n.oid = c.relnamespace
     join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attname = 'id'
      and a.atttypid = 'uuid'::regtype
      and not a.attisdropped
      and c.relkind in ('r', 'p')
      and n.nspname in ('identity', 'platform', 'audit', 'jobs', 'customers', 'dispatch',
                        'ledger', 'messaging', 'analytics', 'files')
      and pg_get_expr(d.adbin, d.adrelid) <> 'platform.uuid_v7()'),
  '{}'::text[],
  'Given the catalog, when every id uuid column with a default is read in the app schemas, then each default is platform.uuid_v7() and none is gen_random_uuid()'
);

insert into jobs.job_types (business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60);
select ok(
  pg_temp.is_v7((select id from jobs.job_types
                  where business_id = pg_temp.id('00a') and key = 'rekey')),
  'Given a new job type inserted with no id, when it is read back, then its id is a UUIDv7'
);

-- No table takes a direct insert from authenticated or jovi_api (they write through functions),
-- so service_role (not a superuser, the same as the stub's) proves the default runs without
-- owner rights: schema usage and execute on the function.
set local role service_role;
insert into jobs.job_types (business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('00a'), 'lockout', 'Lockout', 'key', 30);
reset role;
select ok(
  pg_temp.is_v7((select id from jobs.job_types
                  where business_id = pg_temp.id('00a') and key = 'lockout')),
  'Given a job type inserted with no id as service_role (not a superuser), when it is read back, then its id is a UUIDv7'
);

insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('3f2b8c4e-9a1d-4e6f-8b2a-5c7d9e0f1a2b', pg_temp.id('00a'), '+15551118400', 'Carla',
   '1 Main St', 0);
select is(
  (select id from customers.customers where phone = '+15551118400'),
  '3f2b8c4e-9a1d-4e6f-8b2a-5c7d9e0f1a2b'::uuid,
  'Given a customer inserted with an old v4 id, when it is read back, then the id is unchanged'
);

select col_hasnt_default(
  'files', 'attachments', 'id',
  'Given files.attachments, when its id column is read, then it still has no default'
);

select * from finish();
rollback;
