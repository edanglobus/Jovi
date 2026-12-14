-- SMS code login with limits (B42). Spec: agent-os/specs/2026-12-14-2030-sms-code-limits
-- The API owns the code and every counter (ADR 0015). Phone, address and code are kept only as
-- HMAC-SHA256 hex (LIMITS_HMAC_SECRET), never raw. The tables are global on purpose: a login has
-- no business yet. No one touches them directly: only definer functions, run by jovi_api.
-- sms_codes and sms_verify_attempts are short-lived counters, mutable and with no deleted_at on
-- purpose: rows are updated (tries, used, replaced) and hard-deleted after 2 days. They are not
-- business records, so the append-only and soft-delete rules do not apply.

create table identity.sms_codes (
  id uuid primary key default gen_random_uuid(),
  phone_hmac text not null check (phone_hmac ~ '^[0-9a-f]{64}$'),
  ip_hmac text not null check (ip_hmac ~ '^[0-9a-f]{64}$'),
  code_hmac text not null check (code_hmac ~ '^[0-9a-f]{64}$'),
  wrong_tries smallint not null default 0 check (wrong_tries between 0 and 5),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  replaced_at timestamptz
);
-- Per phone, per address and per UTC day counts; the day index also serves the 2-day cleanup.
create index sms_codes_phone on identity.sms_codes (phone_hmac, created_at);
create index sms_codes_ip on identity.sms_codes (ip_hmac, created_at);
create index sms_codes_created on identity.sms_codes (created_at);

-- One row per verify call, for the per-address limit (20 in 15 minutes).
create table identity.sms_verify_attempts (
  ip_hmac text not null check (ip_hmac ~ '^[0-9a-f]{64}$'),
  at timestamptz not null default now()
);
create index sms_verify_attempts_ip on identity.sms_verify_attempts (ip_hmac, at);

-- The placeholder email the API gave each Supabase user; mint refuses any other (ADR 0015).
-- References auth.users, not identity.users: a person who only logged in has no identity row yet.
create table identity.login_emails (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email ~ '^[^@]+@login\.invalid$'),
  created_at timestamptz not null default now()
);

-- RLS on with no policy and no grant (like identity.invites): jovi_api has no direct table
-- access (ADR 0014) and reads and writes only through the definer functions below.
alter table identity.sms_codes enable row level security;
alter table identity.sms_verify_attempts enable row level security;
alter table identity.login_emails enable row level security;

revoke all on identity.sms_codes, identity.sms_verify_attempts, identity.login_emails
  from public, anon, authenticated, jovi_api;

-- Send steps. Each takes one transaction-scoped lock first, so two sends on any API instance
-- can't both pass a cap. Taking it again in the same transaction does not wait.

-- Deletes code and verify rows made before `before` (no scheduled job needed).
create function identity.sms_delete_old(before timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.sms_codes', 0));
  delete from identity.sms_codes c where c.created_at < sms_delete_old.before;
  delete from identity.sms_verify_attempts a where a.at < sms_delete_old.before;
end
$$;

-- Sends to this address and phone in the last hour, sends for everyone since the UTC day began,
-- and the phone's newest code (for the resend wait).
create function identity.sms_send_counts(
  phone_hmac text, ip_hmac text, hour_ago timestamptz, day_start timestamptz
) returns table (by_ip bigint, by_phone bigint, today bigint, last_to_phone_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.sms_codes', 0));
  return query
  select count(*) filter (where c.ip_hmac = sms_send_counts.ip_hmac
                            and c.created_at > sms_send_counts.hour_ago),
         count(*) filter (where c.phone_hmac = sms_send_counts.phone_hmac
                            and c.created_at > sms_send_counts.hour_ago),
         count(*) filter (where c.created_at >= sms_send_counts.day_start),
         max(c.created_at) filter (where c.phone_hmac = sms_send_counts.phone_hmac)
    from identity.sms_codes c
   where c.created_at >= least(sms_send_counts.hour_ago, sms_send_counts.day_start);
end
$$;

-- Saves a code. Only the newest code works, so the phone's earlier open codes are replaced.
create function identity.sms_add_code(
  phone_hmac text, ip_hmac text, code_hmac text, created_at timestamptz, expires_at timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.sms_codes', 0));
  update identity.sms_codes c set replaced_at = sms_add_code.created_at
   where c.phone_hmac = sms_add_code.phone_hmac and c.used_at is null and c.replaced_at is null;
  insert into identity.sms_codes (phone_hmac, ip_hmac, code_hmac, created_at, expires_at)
  values (sms_add_code.phone_hmac, sms_add_code.ip_hmac, sms_add_code.code_hmac,
          sms_add_code.created_at, sms_add_code.expires_at);
end
$$;

-- Verify steps, in one transaction the API holds.

-- The phone's newest code, row-locked until the transaction ends, so two right tries can't both
-- get a session.
create function identity.sms_newest_code(phone_hmac text) returns setof identity.sms_codes
language sql security definer set search_path = '' as $$
  select c.* from identity.sms_codes c
   where c.phone_hmac = sms_newest_code.phone_hmac
   order by c.created_at desc
   limit 1
     for update
$$;

create function identity.sms_add_wrong_try(id uuid) returns void
language sql security definer set search_path = '' as $$
  update identity.sms_codes c set wrong_tries = c.wrong_tries + 1 where c.id = sms_add_wrong_try.id
$$;

create function identity.sms_mark_used(id uuid, at timestamptz) returns void
language sql security definer set search_path = '' as $$
  update identity.sms_codes c set used_at = sms_mark_used.at where c.id = sms_mark_used.id
$$;

-- A right code is claimed (sms_mark_used) before the session is minted outside the transaction.
-- When minting fails the API releases it: unspent again, only if it is still that claim.
create function identity.sms_release_code(id uuid, used_at timestamptz) returns void
language sql security definer set search_path = '' as $$
  update identity.sms_codes c set used_at = null
   where c.id = sms_release_code.id and c.used_at = sms_release_code.used_at
$$;

-- Counts the address's verify calls since `since`; under `max_calls`, records this one too.
-- One lock per address, so its count is exact across API instances.
create function identity.sms_try_verify_call(
  ip_hmac text, at timestamptz, since timestamptz, max_calls integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(sms_try_verify_call.ip_hmac, 1));
  if (select count(*) from identity.sms_verify_attempts a
       where a.ip_hmac = sms_try_verify_call.ip_hmac and a.at > sms_try_verify_call.since)
     >= sms_try_verify_call.max_calls then
    return false;
  end if;
  insert into identity.sms_verify_attempts (ip_hmac, at)
  values (sms_try_verify_call.ip_hmac, sms_try_verify_call.at);
  return true;
end
$$;

-- The placeholder login email the API gave this user, or null.
create function identity.login_email_of(user_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select e.email from identity.login_emails e where e.user_id = login_email_of.user_id
$$;

create function identity.save_login_email(user_id uuid, email text) returns void
language sql security definer set search_path = '' as $$
  insert into identity.login_emails (user_id, email)
  values (save_login_email.user_id, save_login_email.email)
$$;

-- The live Supabase user with this E.164 phone, after a right code. Only the id, nothing else.
-- Supabase keeps auth phones without the plus; a removed person (deleted_at set) is never found.
create function identity.user_id_by_phone(phone text) returns uuid
language sql stable security definer set search_path = '' as $$
  select a.id
    from auth.users a
    left join identity.users u on u.id = a.id
   where a.phone in (ltrim(user_id_by_phone.phone, '+'), user_id_by_phone.phone)
     and u.deleted_at is null
   order by a.created_at
   limit 1
$$;

-- True when the phone belongs only to removed people: they get no session (spec Out of scope).
create function identity.phone_is_removed(phone text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from identity.users u
                  where u.phone = phone_is_removed.phone and u.deleted_at is not null)
     and not exists (select 1 from identity.users u
                      where u.phone = phone_is_removed.phone and u.deleted_at is null)
$$;

revoke execute on function
  identity.sms_delete_old(timestamptz),
  identity.sms_send_counts(text, text, timestamptz, timestamptz),
  identity.sms_add_code(text, text, text, timestamptz, timestamptz),
  identity.sms_newest_code(text), identity.sms_add_wrong_try(uuid),
  identity.sms_mark_used(uuid, timestamptz), identity.sms_release_code(uuid, timestamptz),
  identity.sms_try_verify_call(text, timestamptz, timestamptz, integer),
  identity.login_email_of(uuid), identity.save_login_email(uuid, text),
  identity.user_id_by_phone(text), identity.phone_is_removed(text)
  from public, anon, authenticated;
grant execute on function
  identity.sms_delete_old(timestamptz),
  identity.sms_send_counts(text, text, timestamptz, timestamptz),
  identity.sms_add_code(text, text, text, timestamptz, timestamptz),
  identity.sms_newest_code(text), identity.sms_add_wrong_try(uuid),
  identity.sms_mark_used(uuid, timestamptz), identity.sms_release_code(uuid, timestamptz),
  identity.sms_try_verify_call(text, timestamptz, timestamptz, integer),
  identity.login_email_of(uuid), identity.save_login_email(uuid, text),
  identity.user_id_by_phone(text), identity.phone_is_removed(text)
  to jovi_api;
