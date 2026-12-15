-- B178 acceptance: shared rate limit counters, only through platform.take_rate_limits.
-- Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits ("Permissions and data (pgTAP)")
-- B223: platform.take_rate_limits_wait, spec agent-os/specs/2026-12-15-2030-upload-retry-after ("Data")
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

grant usage on schema extensions to jovi_api;

-- Runs one statement as a role and answers its SQLSTATE, 'ok', or 'missing' while the table or
-- function is not there yet (so a red run fails each line instead of stopping the file).
create function pg_temp.state_as(who text, statement text) returns text
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000178a1', 'role', who)::text, true);
  if who <> 'owner' then
    execute format('set local role %I', who);
  end if;
  execute statement;
  reset role;
  return 'ok';
exception when undefined_table or undefined_function or invalid_schema_name then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- Calls take_rate_limits as jovi_api; answers its index, or null when it fails.
create function pg_temp.take(names text[], keys text[], caps integer[], windows integer[])
returns integer language plpgsql as $$
declare
  answer integer;
begin
  set local role jovi_api;
  execute 'select platform.take_rate_limits($1, $2, $3, $4)' into answer
    using names, keys, caps, windows;
  reset role;
  return answer;
exception when others then
  reset role;
  return null;
end
$$;

-- Calls take_rate_limits_wait as jovi_api; answers {full_at, wait_ms}, or null when it fails.
create function pg_temp.take_wait(names text[], keys text[], caps integer[], windows integer[])
returns integer[] language plpgsql as $$
declare
  answer integer[];
begin
  set local role jovi_api;
  execute 'select array[full_at, wait_ms] from platform.take_rate_limits_wait($1, $2, $3, $4)'
    into answer using names, keys, caps, windows;
  reset role;
  return answer;
exception when others then
  reset role;
  return null;
end
$$;

-- Rows of the table, read as the owner; -1 while the table is missing.
create function pg_temp.counter_rows() returns bigint language plpgsql as $$
declare
  n bigint;
begin
  execute 'select count(*) from platform.rate_limit_counters' into n;
  return n;
exception when undefined_table then
  return -1;
end
$$;

-- One counter's hits and whether its window is open, as the owner; null while the table is missing.
create function pg_temp.counter(counter_name text, key text) returns text[] language plpgsql as $$
declare
  answer text[];
begin
  execute 'select array[hits::text, (ends_at > now())::text] from platform.rate_limit_counters
            where name = $1 and key_hmac = $2' into answer using counter_name, key;
  return answer;
exception when undefined_table then
  return null;
end
$$;

-- Rows holding one key, as the owner; -1 while the table is missing.
create function pg_temp.rows_with(key text) returns bigint language plpgsql as $$
declare
  n bigint;
begin
  execute 'select count(*) from platform.rate_limit_counters where key_hmac = $1' into n using key;
  return n;
exception when undefined_table then
  return -1;
end
$$;

-- Table -------------------------------------------------------------------------------------------

select is(
  (select string_agg(format('%s %s', r, pg_temp.state_as(r, s)), ', ' order by r, s)
     from unnest(array['anon', 'authenticated', 'jovi_api']) r
     cross join unnest(array[
       'select 1 from platform.rate_limit_counters',
       $i$insert into platform.rate_limit_counters (name, key_hmac, started_at, ends_at, hits)
          values ('t', repeat('a', 64), now(), now() + interval '1 minute', 1)$i$,
       'update platform.rate_limit_counters set hits = hits + 1',
       'delete from platform.rate_limit_counters']) s),
  (select string_agg(format('%s 42501', r), ', ' order by r, s)
     from unnest(array['anon', 'authenticated', 'jovi_api']) r
     cross join unnest(array['1', '2', '3', '4']) s),
  'Given anon, authenticated or jovi_api, when they select, insert, update or delete platform.rate_limit_counters, then they are refused'
);

select ok(
  coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('platform.rate_limit_counters')), false)
    and not exists (select 1 from pg_policies where schemaname = 'platform' and tablename = 'rate_limit_counters'),
  'Given the table, when RLS is checked, then RLS is on and there is no policy'
);

-- Function ----------------------------------------------------------------------------------------

select is(
  array[
    pg_temp.state_as('jovi_api', $s$select platform.take_rate_limits(array['api_per_user'], array[repeat('c', 64)], array[5], array[60000])$s$),
    pg_temp.state_as('anon', $s$select platform.take_rate_limits(array['api_per_user'], array[repeat('c', 64)], array[5], array[60000])$s$),
    pg_temp.state_as('authenticated', $s$select platform.take_rate_limits(array['api_per_user'], array[repeat('c', 64)], array[5], array[60000])$s$)],
  array['ok', '42501', '42501'],
  'Given platform.take_rate_limits, when jovi_api calls it, then it works; anon and authenticated cannot call it'
);

-- Each bad call answers its SQLSTATE; none may leave a row behind.
create temp table bad_calls (what text, sql text);
insert into bad_calls values
  ('lengths', $s$select platform.take_rate_limits(array['a_b', 'c_d'], array[repeat('d', 64)], array[5], array[60000])$s$),
  ('five checks', $s$select platform.take_rate_limits(array['a','b','c','d','e'], array[repeat('d', 64), repeat('d', 64), repeat('d', 64), repeat('d', 64), repeat('d', 64)], array[5,5,5,5,5], array[60000,60000,60000,60000,60000])$s$),
  ('bad name', $s$select platform.take_rate_limits(array['Bad-Name!'], array[repeat('d', 64)], array[5], array[60000])$s$),
  ('bad key', $s$select platform.take_rate_limits(array['api_per_user'], array['user-1'], array[5], array[60000])$s$),
  ('cap 0', $s$select platform.take_rate_limits(array['api_per_user'], array[repeat('d', 64)], array[0], array[60000])$s$),
  ('window short', $s$select platform.take_rate_limits(array['api_per_user'], array[repeat('d', 64)], array[5], array[999])$s$),
  ('window long', $s$select platform.take_rate_limits(array['api_per_user'], array[repeat('d', 64)], array[5], array[86400001])$s$);

select is(
  (select string_agg(format('%s %s', what, pg_temp.state_as('jovi_api', sql)), ', ' order by what) from bad_calls)
    || format(', rows %s', pg_temp.rows_with(repeat('d', 64))),
  (select string_agg(format('%s 22023', what), ', ' order by what) from bad_calls) || ', rows 0',
  'Given arrays of different lengths, more than 4 checks, a bad name, a key that is not 64 hex, a cap below 1 or a window outside 1 s to 1 day, when take_rate_limits is called, then it raises 22023 and counts nothing'
);

select is(
  array[pg_temp.take(array['api_per_ip', 'api_per_user'], array[repeat('e', 64), repeat('f', 64)], array[1, 5], array[60000, 60000]),
        pg_temp.take(array['api_per_ip', 'api_per_user'], array[repeat('e', 64), repeat('f', 64)], array[1, 5], array[60000, 60000])],
  array[0, 1],
  'Given two checks with room, when take_rate_limits is called, then it answers 0; when the first is full, it answers 1 (its 1-based index)'
);

-- Window ------------------------------------------------------------------------------------------

do $$
begin
  execute $i$insert into platform.rate_limit_counters (name, key_hmac, started_at, ends_at, hits)
             values ('api_per_user', repeat('9', 64), now() - interval '2 minutes', now() - interval '1 minute', 5)$i$;
exception when undefined_table then null;
end
$$;

select is(
  array[pg_temp.take(array['api_per_user'], array[repeat('9', 64)], array[5], array[60000])::text,
        (pg_temp.counter('api_per_user', repeat('9', 64)))[1],
        (pg_temp.counter('api_per_user', repeat('9', 64)))[2]],
  array['0', '1', 'true'],
  'Given a counter whose window ended, when it is taken again, then it starts again at one hit'
);

-- Wait (B223) ------------------------------------------------------------------------------------

do $$
begin
  execute $i$insert into platform.rate_limit_counters (name, key_hmac, started_at, ends_at, hits)
             values ('api_per_user', repeat('1', 64), now() - interval '30 seconds', now() + interval '30 seconds', 5)$i$;
exception when undefined_table then null;
end
$$;

select is(
  (select array[w[1], case when w[2] between 25000 and 30000 then 1 else 0 end]
     from (select pg_temp.take_wait(array['api_per_ip', 'api_per_user'], array[repeat('2', 64), repeat('1', 64)],
                                    array[5, 5], array[60000, 60000]) as w) t)
    || array[pg_temp.rows_with(repeat('2', 64))::integer,
             coalesce((pg_temp.counter('api_per_user', repeat('1', 64)))[1]::integer, -1)],
  array[2, 1, 0, 5],
  'Given a full check, when `platform.take_rate_limits_wait` is called, then it answers its index and the ms left in its window, and counts nothing'
);

select is(
  pg_temp.take_wait(array['api_per_ip', 'api_per_user'], array[repeat('3', 64), repeat('4', 64)],
                    array[5, 5], array[60000, 60000])
    || array[coalesce((pg_temp.counter('api_per_ip', repeat('3', 64)))[1]::integer, -1),
             coalesce((pg_temp.counter('api_per_user', repeat('4', 64)))[1]::integer, -1)],
  array[0, 0, 1, 1],
  'Given checks with room, when `platform.take_rate_limits_wait` is called, then it answers 0 and 0 and counts one hit on each'
);

create temp table bad_wait_calls as
  select what, replace(sql, 'platform.take_rate_limits(', 'platform.take_rate_limits_wait(')
                 || ' ' as sql
    from bad_calls;
update bad_wait_calls set sql = replace(sql, 'select platform.take_rate_limits_wait(', 'select * from platform.take_rate_limits_wait(');

select is(
  (select string_agg(format('%s %s', what, pg_temp.state_as('jovi_api', sql)), ', ' order by what) from bad_wait_calls)
    || format(', rows %s', pg_temp.rows_with(repeat('d', 64))),
  (select string_agg(format('%s 22023', what), ', ' order by what) from bad_wait_calls) || ', rows 0',
  'Given bad arrays, names, keys, caps or windows, when `platform.take_rate_limits_wait` is called, then it raises 22023 and counts nothing'
);

select is(
  array[pg_temp.take(array['api_per_ip', 'api_per_user'], array[repeat('5', 64), repeat('6', 64)], array[1, 5], array[60000, 60000]),
        pg_temp.take(array['api_per_ip', 'api_per_user'], array[repeat('5', 64), repeat('6', 64)], array[1, 5], array[60000, 60000]),
        pg_temp.take(array['api_per_user', 'api_per_ip'], array[repeat('6', 64), repeat('5', 64)], array[5, 1], array[60000, 60000])],
  array[0, 1, 2],
  'Given `platform.take_rate_limits`, when it is called after the migration, then it answers as before (0 or the full index)'
);

select is(
  array[
    pg_temp.state_as('jovi_api', $s$select * from platform.take_rate_limits_wait(array['api_per_user'], array[repeat('7', 64)], array[5], array[60000])$s$),
    pg_temp.state_as('anon', $s$select * from platform.take_rate_limits_wait(array['api_per_user'], array[repeat('7', 64)], array[5], array[60000])$s$),
    pg_temp.state_as('authenticated', $s$select * from platform.take_rate_limits_wait(array['api_per_user'], array[repeat('7', 64)], array[5], array[60000])$s$)],
  array['ok', '42501', '42501'],
  'Given `platform.take_rate_limits_wait`, when `jovi_api` calls it, then it works; `anon` and `authenticated` cannot call it'
);

-- Cleanup -----------------------------------------------------------------------------------------

select is(
  (select string_agg(format('%s %s', r, pg_temp.state_as(r, 'select platform.delete_old_rate_limits()')), ', ' order by r)
     from unnest(array['anon', 'authenticated', 'jovi_api', 'service_role']) r),
  'anon 42501, authenticated 42501, jovi_api 42501, service_role 42501',
  'Given platform.delete_old_rate_limits, when anyone but the owner calls it, then it is refused'
);

select is(
  (select count(*)::int from cron.job
    where jobname = 'delete-old-rate-limits'
      and command ilike '%platform.delete_old_rate_limits()%'),
  1,
  'Given the migrations ran, when cron.job is read, then the cron job delete-old-rate-limits is scheduled to run platform.delete_old_rate_limits()'
);

select ok(
  pg_temp.counter_rows() >= 0
    and exists (select 1 from pg_class where oid = to_regclass('platform.rate_limit_counters') and relpersistence = 'u'),
  'Given the table, when it is read from the catalog, then it is unlogged (short-lived counters)'
);

select * from finish();
rollback;
