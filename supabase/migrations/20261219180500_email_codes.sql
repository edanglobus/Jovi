-- Log in without SMS (B132, ADR 0020): emailed codes for sign up and forgot password, and the
-- proven login email with its Argon2id password hash.
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B132 build")
-- Same shape as the SMS code tables (20261214210000): address, IP and code are kept only as
-- HMAC-SHA256 hex (LIMITS_HMAC_SECRET), never raw. Global on purpose: a sign up has no business.
-- email_codes and email_verify_attempts are short-lived counters, updated and hard-deleted after
-- 2 days, not business records.

create table identity.email_codes (
  id uuid primary key default gen_random_uuid(),
  -- What the code may do: only that, and only for the address it was sent to.
  purpose text not null check (purpose in ('sign_up', 'password_reset', 'email_change')),
  address_hmac text not null check (address_hmac ~ '^[0-9a-f]{64}$'),
  ip_hmac text not null check (ip_hmac ~ '^[0-9a-f]{64}$'),
  -- Null: the request counted but no code went out (unknown name, or an address that already
  -- logs in got the "you already have an account" email). Such a row never checks a code.
  code_hmac text check (code_hmac ~ '^[0-9a-f]{64}$'),
  wrong_tries smallint not null default 0 check (wrong_tries between 0 and 5),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  replaced_at timestamptz
);
-- Per address, per IP and per UTC day counts; the day index also serves the 2-day cleanup.
create index email_codes_address on identity.email_codes (address_hmac, created_at);
create index email_codes_ip on identity.email_codes (ip_hmac, created_at);
create index email_codes_created on identity.email_codes (created_at);

-- One row per verify call (sign up or reset confirm), for the per-IP limit (20 in 15 minutes).
create table identity.email_verify_attempts (
  ip_hmac text not null check (ip_hmac ~ '^[0-9a-f]{64}$'),
  at timestamptz not null default now()
);
create index email_verify_attempts_ip on identity.email_verify_attempts (ip_hmac, at);

-- One row per person: the proven login email (lower case, unique) and the Argon2id hash.
-- auth.users keeps only the placeholder email (ADR 0015, identity.login_emails).
create table identity.user_logins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique
    check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+$'
           and email !~ '@login\.invalid$'),
  password_hash text check (password_hash ~ '^\$argon2id\$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- RLS on, no policy, no grant: jovi_api uses only the definer functions below (ADR 0014).
alter table identity.email_codes enable row level security;
alter table identity.email_verify_attempts enable row level security;
alter table identity.user_logins enable row level security;
revoke all on identity.email_codes, identity.email_verify_attempts, identity.user_logins
  from public, anon, authenticated, jovi_api;

-- Send steps. Each takes the one email send lock first, so two sends on any API instance can't
-- both pass a cap. Taking it again in the same transaction does not wait.

create function identity.email_delete_old(before timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.email_codes', 0));
  delete from identity.email_codes c where c.created_at < email_delete_old.before;
  delete from identity.email_verify_attempts a where a.at < email_delete_old.before;
end
$$;

-- Requests from this IP and for this address in the last hour (every purpose), requests for
-- everyone since the UTC day began, and the address's newest request (for the resend wait).
create function identity.email_send_counts(
  address_hmac text, ip_hmac text, hour_ago timestamptz, day_start timestamptz
) returns table (by_ip bigint, by_address bigint, today bigint, last_to_address_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.email_codes', 0));
  return query
  select count(*) filter (where c.ip_hmac = email_send_counts.ip_hmac
                            and c.created_at > email_send_counts.hour_ago),
         count(*) filter (where c.address_hmac = email_send_counts.address_hmac
                            and c.created_at > email_send_counts.hour_ago),
         count(*) filter (where c.created_at >= email_send_counts.day_start),
         max(c.created_at) filter (where c.address_hmac = email_send_counts.address_hmac)
    from identity.email_codes c
   where c.created_at >= least(email_send_counts.hour_ago, email_send_counts.day_start);
end
$$;

-- Saves a request. Only the newest code of a purpose works, so the address's earlier open codes
-- of that purpose are replaced.
create function identity.email_add_code(
  purpose text, address_hmac text, ip_hmac text, code_hmac text, created_at timestamptz,
  expires_at timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.email_codes', 0));
  update identity.email_codes c set replaced_at = email_add_code.created_at
   where c.address_hmac = email_add_code.address_hmac and c.purpose = email_add_code.purpose
     and c.used_at is null and c.replaced_at is null;
  insert into identity.email_codes (purpose, address_hmac, ip_hmac, code_hmac, created_at, expires_at)
  values (email_add_code.purpose, email_add_code.address_hmac, email_add_code.ip_hmac,
          email_add_code.code_hmac, email_add_code.created_at, email_add_code.expires_at);
end
$$;

-- Verify steps, in one transaction the API holds.

-- The address's newest row of this purpose, row-locked until the transaction ends, so two right
-- tries can't both claim it.
create function identity.email_newest_code(purpose text, address_hmac text)
returns setof identity.email_codes
language sql security definer set search_path = '' as $$
  select c.* from identity.email_codes c
   where c.address_hmac = email_newest_code.address_hmac and c.purpose = email_newest_code.purpose
   order by c.created_at desc
   limit 1
     for update
$$;

create function identity.email_add_wrong_try(id uuid) returns void
language sql security definer set search_path = '' as $$
  update identity.email_codes c set wrong_tries = c.wrong_tries + 1
   where c.id = email_add_wrong_try.id and c.wrong_tries < 5
$$;

create function identity.email_mark_used(id uuid, at timestamptz) returns void
language sql security definer set search_path = '' as $$
  update identity.email_codes c set used_at = email_mark_used.at where c.id = email_mark_used.id
$$;

-- Minting failed before a session could exist: unspent again, only if it is still that claim.
create function identity.email_release_code(id uuid, used_at timestamptz) returns void
language sql security definer set search_path = '' as $$
  update identity.email_codes c set used_at = null
   where c.id = email_release_code.id and c.used_at = email_release_code.used_at
$$;

-- Counts the IP's verify calls since `since`; under `max_calls`, records this one too.
create function identity.email_try_verify_call(
  ip_hmac text, at timestamptz, since timestamptz, max_calls integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('identity.email_verify:' || email_try_verify_call.ip_hmac, 1));
  if (select count(*) from identity.email_verify_attempts a
       where a.ip_hmac = email_try_verify_call.ip_hmac and a.at > email_try_verify_call.since)
     >= email_try_verify_call.max_calls then
    return false;
  end if;
  insert into identity.email_verify_attempts (ip_hmac, at)
  values (email_try_verify_call.ip_hmac, email_try_verify_call.at);
  return true;
end
$$;

-- The live person who logs in with this email, or null. Only the id.
create function identity.user_login_by_email(email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.user_id
    from identity.user_logins l
    join identity.users u on u.id = l.user_id and u.deleted_at is null
   where l.email = lower(btrim(user_login_by_email.email))
$$;

-- True when any person, live or removed, has this login email. Sign up treats it as taken: the
-- email stays unique, so a removed person's email gets the "you already have an account" notice.
create function identity.user_login_email_taken(email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from identity.user_logins l
     where l.email = lower(btrim(user_login_email_taken.email)))
$$;

-- Saves a new person after a right sign up code and a minted session: identity.users (name,
-- optional contact phone), the proven login email with the hash, and the login log row.
-- 'taken' when the email got an account meanwhile; then nothing is saved.
create function identity.sign_up_account(
  user_id uuid, email text, password_hash text, name text, phone text
) returns text
language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into identity.users (id, phone, name)
    values (sign_up_account.user_id, sign_up_account.phone, btrim(sign_up_account.name));
    insert into identity.user_logins (user_id, email, password_hash)
    values (sign_up_account.user_id, lower(btrim(sign_up_account.email)),
            sign_up_account.password_hash);
  exception when unique_violation then
    return 'taken';
  end;
  perform audit.record_login(sign_up_account.user_id, 'sign_up', null);
  return 'created';
end
$$;

-- Saves a new password after a right reset code (before the session is minted), and the login
-- log row.
-- False when the person has no login (removed meanwhile); then nothing is saved.
create function identity.password_reset_save(user_id uuid, password_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update identity.user_logins l
     set password_hash = password_reset_save.password_hash, updated_at = now()
   where l.user_id = password_reset_save.user_id;
  if not found then
    return false;
  end if;
  perform audit.record_login(password_reset_save.user_id, 'password_reset', null);
  return true;
end
$$;

revoke execute on function
  identity.email_delete_old(timestamptz),
  identity.email_send_counts(text, text, timestamptz, timestamptz),
  identity.email_add_code(text, text, text, text, timestamptz, timestamptz),
  identity.email_newest_code(text, text), identity.email_add_wrong_try(uuid),
  identity.email_mark_used(uuid, timestamptz), identity.email_release_code(uuid, timestamptz),
  identity.email_try_verify_call(text, timestamptz, timestamptz, integer),
  identity.user_login_by_email(text), identity.user_login_email_taken(text),
  identity.sign_up_account(uuid, text, text, text, text),
  identity.password_reset_save(uuid, text)
  from public, anon, authenticated;
grant execute on function
  identity.email_delete_old(timestamptz),
  identity.email_send_counts(text, text, timestamptz, timestamptz),
  identity.email_add_code(text, text, text, text, timestamptz, timestamptz),
  identity.email_newest_code(text, text), identity.email_add_wrong_try(uuid),
  identity.email_mark_used(uuid, timestamptz), identity.email_release_code(uuid, timestamptz),
  identity.email_try_verify_call(text, timestamptz, timestamptz, integer),
  identity.user_login_by_email(text), identity.user_login_email_taken(text),
  identity.sign_up_account(uuid, text, text, text, text),
  identity.password_reset_save(uuid, text)
  to jovi_api;
