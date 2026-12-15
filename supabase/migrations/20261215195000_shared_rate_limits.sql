-- Shared rate limits (B178). Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits
-- Every API instance counts in one table, so N instances no longer allow N times each limit.
-- Keys arrive only as HMAC-SHA256 hex (LIMITS_HMAC_SECRET): no user id or address is stored.
-- Global on purpose (no business_id, like identity.sms_codes): a limit is per person or address
-- across businesses. Mutable short-lived counters with no deleted_at, not business records, so no
-- audit trigger. Unlogged: no WAL per request; a crash only resets the counters.

create unlogged table platform.rate_limit_counters (
  name text not null check (name ~ '^[a-z_]{1,40}$'),
  key_hmac text not null check (key_hmac ~ '^[0-9a-f]{64}$'),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  hits integer not null check (hits >= 1),
  primary key (name, key_hmac)
);
-- For the cleanup.
create index rate_limit_counters_ends_at on platform.rate_limit_counters (ends_at);

-- RLS on with no policy and no grant: jovi_api uses only take_rate_limits (ADR 0014).
alter table platform.rate_limit_counters enable row level security;
revoke all on platform.rate_limit_counters from public, anon, authenticated, service_role, jovi_api;

-- Takes one hit on each check, all or nothing. Answers 0 when every check had room (and counts
-- one hit on each), else the 1-based index of the first full check (and counts nothing).
-- The database clock decides windows (instance clocks differ). A window starts at a key's first hit.
create function platform.take_rate_limits(
  names text[], key_hmacs text[], caps integer[], window_ms integer[]
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := coalesce(pg_catalog.array_length(names, 1), 0);
  i integer;
  row_hits integer;
  row_ends timestamptz;
  full_at integer := 0;
begin
  if n < 1 or n > 4
     or coalesce(pg_catalog.array_length(key_hmacs, 1), 0) <> n
     or coalesce(pg_catalog.array_length(caps, 1), 0) <> n
     or coalesce(pg_catalog.array_length(window_ms, 1), 0) <> n then
    raise exception 'take_rate_limits: 1 to 4 checks, arrays of one length' using errcode = '22023';
  end if;
  for i in 1..n loop
    if names[i] is null or names[i] !~ '^[a-z_]{1,40}$'
       or key_hmacs[i] is null or key_hmacs[i] !~ '^[0-9a-f]{64}$'
       or caps[i] is null or caps[i] < 1
       or window_ms[i] is null or window_ms[i] < 1000 or window_ms[i] > 86400000 then
      raise exception 'take_rate_limits: bad check %', i using errcode = '22023';
    end if;
  end loop;

  -- Missing rows first. hits must be >= 1, so a new row starts with its window already ended.
  insert into platform.rate_limit_counters as r (name, key_hmac, started_at, ends_at, hits)
  select names[g.i], key_hmacs[g.i], pg_catalog.now(), pg_catalog.now(), 1
    from pg_catalog.generate_subscripts(names, 1) as g(i)
   order by 1, 2
  on conflict (name, key_hmac) do nothing;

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
      exit;
    end if;
  end loop;
  if full_at > 0 then
    return full_at;
  end if;

  for i in 1..n loop
    update platform.rate_limit_counters r
       set hits = case when r.ends_at > pg_catalog.now() then r.hits + 1 else 1 end,
           started_at = case when r.ends_at > pg_catalog.now() then r.started_at else pg_catalog.now() end,
           ends_at = case when r.ends_at > pg_catalog.now() then r.ends_at
                          else pg_catalog.now() + pg_catalog.make_interval(secs => window_ms[i] / 1000.0) end
     where r.name = names[i] and r.key_hmac = key_hmacs[i];
  end loop;
  return 0;
end
$$;

revoke execute on function platform.take_rate_limits(text[], text[], integer[], integer[])
  from public, anon, authenticated, service_role;
grant execute on function platform.take_rate_limits(text[], text[], integer[], integer[])
  to jovi_api;

-- Deletes counters whose window ended. Not security definer: the cron job runs it as the owner.
create function platform.delete_old_rate_limits()
returns void
language sql set search_path = '' as $$
  delete from platform.rate_limit_counters where ends_at < pg_catalog.now();
$$;

revoke execute on function platform.delete_old_rate_limits()
  from public, anon, authenticated, service_role, jovi_api;

-- pg_cron is loaded by 20261215020300 (or stubbed on plain Postgres). Every 10 minutes; replaces
-- a job of the same name, so one job stays.
select cron.schedule(
  'delete-old-rate-limits',
  '*/10 * * * *',
  'select platform.delete_old_rate_limits()'
);
