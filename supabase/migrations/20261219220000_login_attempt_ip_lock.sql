-- Login lockout hardening (B274): the per-IP cap is now hard.
-- Spec: agent-os/specs/2026-12-19-0829-login-lockout-hardening (shape.md "Database")

-- Counts and takes one try before the password is checked, so parallel tries can't pass the
-- lockout. 'ip_limited' or 'locked' takes nothing; else one row per key, which the API forgets
-- when the password is right. A key is a lock key: an account's HMAC or an unknown name's HMAC.
-- The IP is locked first (advisory lock), so parallel tries for different names from one IP
-- can't each see the same count: the IP cap is hard. Then the keys, in sorted order. Every
-- caller locks IP then keys, so no deadlock. Same signature: the grants stay.
create or replace function identity.login_attempt_take(
  name_hmacs text[], ip_hmac text, at timestamptz, since timestamptz, name_limit integer,
  ip_limit integer
) returns table (outcome text, attempt_ids uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  name text;
  this_try uuid := gen_random_uuid();
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('identity.login_attempts:ip:' || login_attempt_take.ip_hmac, 0));
  foreach name in array (select array_agg(n order by n) from unnest(login_attempt_take.name_hmacs) n)
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('identity.login_attempts:' || name, 0));
  end loop;
  if (select count(distinct a.try_id) from identity.login_attempts a
       where a.ip_hmac = login_attempt_take.ip_hmac and a.at > login_attempt_take.since)
     >= login_attempt_take.ip_limit then
    return query select 'ip_limited'::text, '{}'::uuid[];
    return;
  end if;
  if exists (select 1 from identity.login_attempts a
              where a.name_hmac = any (login_attempt_take.name_hmacs)
                and a.at > login_attempt_take.since
              group by a.name_hmac
             having count(*) >= login_attempt_take.name_limit) then
    return query select 'locked'::text, '{}'::uuid[];
    return;
  end if;
  return query
  with taken as (
    insert into identity.login_attempts (try_id, name_hmac, ip_hmac, at)
    select this_try, n, login_attempt_take.ip_hmac, login_attempt_take.at
      from unnest(login_attempt_take.name_hmacs) n
    returning id)
  select 'taken'::text, coalesce(array_agg(t.id), '{}') from taken t;
end
$$;
