-- Rate limit wait (B223). Spec: agent-os/specs/2026-12-15-2030-upload-retry-after
-- take_rate_limits_wait is take_rate_limits (B178) plus the ms left in the full check's window,
-- so a 429 can carry Retry-After by the database clock. The old function now wraps it: one body,
-- and instances still on the old code keep working while a deploy rolls. No table change.

-- Takes one hit on each check, all or nothing. full_at: 0 when every check had room (and counts
-- one hit on each), else the 1-based index of the first full check (and counts nothing).
-- wait_ms: ms left in that check's window, rounded up; 0 when nothing is full.
create function platform.take_rate_limits_wait(
  names text[], key_hmacs text[], caps integer[], window_ms integer[]
) returns table (full_at integer, wait_ms integer)
language plpgsql security definer set search_path = '' as $$
declare
  n integer := coalesce(pg_catalog.array_length(names, 1), 0);
  i integer;
  row_hits integer;
  row_ends timestamptz;
  new_names text[];
  new_keys text[];
begin
  if n < 1 or n > 4
     or coalesce(pg_catalog.array_length(key_hmacs, 1), 0) <> n
     or coalesce(pg_catalog.array_length(caps, 1), 0) <> n
     or coalesce(pg_catalog.array_length(window_ms, 1), 0) <> n then
    raise exception 'take_rate_limits_wait: 1 to 4 checks, arrays of one length' using errcode = '22023';
  end if;
  for i in 1..n loop
    if names[i] is null or names[i] !~ '^[a-z_]{1,40}$'
       or key_hmacs[i] is null or key_hmacs[i] !~ '^[0-9a-f]{64}$'
       or caps[i] is null or caps[i] < 1
       or window_ms[i] is null or window_ms[i] < 1000 or window_ms[i] > 86400000 then
      raise exception 'take_rate_limits_wait: bad check %', i using errcode = '22023';
    end if;
  end loop;

  -- Missing rows first. hits must be >= 1, so a new row starts with its window already ended.
  -- Remembered, so a refused take leaves no row behind.
  with added as (
    insert into platform.rate_limit_counters as r (name, key_hmac, started_at, ends_at, hits)
    select names[g.i], key_hmacs[g.i], pg_catalog.now(), pg_catalog.now(), 1
      from pg_catalog.generate_subscripts(names, 1) as g(i)
     order by 1, 2
    on conflict (name, key_hmac) do nothing
    returning r.name, r.key_hmac
  )
  select coalesce(pg_catalog.array_agg(added.name), '{}'),
         coalesce(pg_catalog.array_agg(added.key_hmac), '{}')
    into new_names, new_keys
    from added;

  -- Lock in name and key order, so two takes on the same keys never deadlock.
  perform 1
     from platform.rate_limit_counters r
     join pg_catalog.generate_subscripts(names, 1) as g(i)
       on r.name = names[g.i] and r.key_hmac = key_hmacs[g.i]
    order by r.name, r.key_hmac
      for update of r;

  for i in 1..n loop
    select r.hits, r.ends_at into row_hits, row_ends
      from platform.rate_limit_counters r
     where r.name = names[i] and r.key_hmac = key_hmacs[i];
    -- An ended window holds no hits.
    if row_ends > pg_catalog.now() and row_hits >= caps[i] then
      full_at := i;
      wait_ms := pg_catalog.ceil(
        extract(epoch from (row_ends - pg_catalog.now())) * 1000
      )::integer;
      -- unnest of two arrays is FROM syntax, not a pg_catalog function.
      delete from platform.rate_limit_counters r
       using unnest(new_names, new_keys) as u(name, key_hmac)
       where r.name = u.name and r.key_hmac = u.key_hmac;
      return next;
      return;
    end if;
  end loop;

  for i in 1..n loop
    update platform.rate_limit_counters r
       set hits = case when r.ends_at > pg_catalog.now() then r.hits + 1 else 1 end,
           started_at = case when r.ends_at > pg_catalog.now() then r.started_at else pg_catalog.now() end,
           ends_at = case when r.ends_at > pg_catalog.now() then r.ends_at
                          else pg_catalog.now() + pg_catalog.make_interval(secs => window_ms[i] / 1000.0) end
     where r.name = names[i] and r.key_hmac = key_hmacs[i];
  end loop;
  full_at := 0;
  wait_ms := 0;
  return next;
end
$$;

revoke execute on function platform.take_rate_limits_wait(text[], text[], integer[], integer[])
  from public, anon, authenticated, service_role;
grant execute on function platform.take_rate_limits_wait(text[], text[], integer[], integer[])
  to jovi_api;

-- B178's function, same arguments and answer, now one call to the new body. Grants are kept.
-- Security invoker: jovi_api can already run take_rate_limits_wait, which does the work.
create or replace function platform.take_rate_limits(
  names text[], key_hmacs text[], caps integer[], window_ms integer[]
) returns integer
language sql security invoker set search_path = '' as $$
  select w.full_at from platform.take_rate_limits_wait(names, key_hmacs, caps, window_ms) as w;
$$;
