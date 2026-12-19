-- Password login, lockout and Me > Login & security (B37).
-- Specs: agent-os/specs/2026-12-13-0840-login ("Email or username and password API") and
-- agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build", choices 4 to 6).
-- Names, IPs and reserved usernames are kept only as HMAC-SHA256 hex: the lockout under
-- LIMITS_HMAC_SECRET, reserved usernames under RESERVED_NAMES_HMAC_SECRET (never rotated).
-- jovi_api uses only the definer functions below (ADR 0014); no client role may call them.

-- Usernames: 3 to 30 of a-z, 0-9, "." and "_", at least one letter, saved lower case by the API.
-- An existing table: the check is added not valid (new rows are checked), validated in
-- 20261219210200; the unique index is its own migration (20261219210100).
alter table identity.users add column username text;
alter table identity.users add constraint users_username_format
  check (username ~ '^[a-z0-9._]{3,30}$' and username ~ '[a-z]') not valid;

-- A login name is never shown to other people: a manager keeps reading the team list columns,
-- never the username (Permissions line 4). Column grants replace the table grant.
revoke select on identity.users from authenticated;
grant select (id, phone, name, created_at, updated_at, deleted_at) on identity.users
  to authenticated;

-- identity.audit_user_change logs a username change in each business as "changed" (ADR 0011).
insert into audit.columns (table_name, column_name, personal) values
  ('identity.users', 'username', true);

-- Every username ever saved, as an HMAC, with the person who saved it: an old or removed
-- person's name is never given to anyone else, while its owner may take it back. Erasing a person
-- (B232) clears only the readable column. Append only.
create table identity.reserved_usernames (
  name_hmac text primary key check (name_hmac ~ '^[0-9a-f]{64}$'),
  user_id uuid not null,
  created_at timestamptz not null default now()
);

-- One row per failed password login (or wrong current password) for one typed name, trimmed and
-- lower case. No business: a login has none. Rows older than 1 hour go hourly (cleanup migration).
-- One try for several names (a wrong current password counts for the email and the username)
-- shares a try_id, so the per-IP cap counts it once.
create table identity.login_attempts (
  id uuid primary key default gen_random_uuid(),
  try_id uuid not null default gen_random_uuid(),
  name_hmac text not null check (name_hmac ~ '^[0-9a-f]{64}$'),
  ip_hmac text not null check (ip_hmac ~ '^[0-9a-f]{64}$'),
  at timestamptz not null default now()
);
create index login_attempts_name on identity.login_attempts (name_hmac, at);
create index login_attempts_ip on identity.login_attempts (ip_hmac, at);
create index login_attempts_at on identity.login_attempts (at);

alter table identity.reserved_usernames enable row level security;
alter table identity.login_attempts enable row level security;
revoke all on identity.reserved_usernames, identity.login_attempts
  from public, anon, authenticated, jovi_api;

-- A person's own login change (password, email, username) belongs to no business, so its audit
-- row has no business_id (B37). Business rows keep theirs; only this kind is written without.
-- The check keeps every other row with a business: a row without one must be such a change, of
-- the person themself, with no values (ADR 0011). Not valid here, validated in 20261219210200.
alter table audit.log alter column business_id drop not null;
alter table audit.log add constraint log_business_or_own_login check (
  business_id is not null
  or (action in ('identity.users.username_change', 'identity.user_logins.password_change',
                 'identity.user_logins.email_change', 'identity.user_logins.password_reset')
      and actor_user_id = row_id and before is null and after is null
      and changed_columns = '{}')) not valid;

-- An email change code is bound to the person who asked and the new address (shape "B37
-- build"): the row keeps the person's id, while the per-address caps still count the plain
-- address HMAC. Null for sign up and reset codes.
alter table identity.email_codes add column user_id uuid;

-- B132's email_add_code with the person: only that person's open codes of the purpose for the
-- address are replaced, so two people's email change codes never replace each other.
create function identity.email_add_code(
  purpose text, address_hmac text, ip_hmac text, code_hmac text, created_at timestamptz,
  expires_at timestamptz, user_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.email_codes', 0));
  update identity.email_codes c set replaced_at = email_add_code.created_at
   where c.address_hmac = email_add_code.address_hmac and c.purpose = email_add_code.purpose
     and c.user_id is not distinct from email_add_code.user_id
     and c.used_at is null and c.replaced_at is null;
  insert into identity.email_codes
    (purpose, address_hmac, ip_hmac, code_hmac, created_at, expires_at, user_id)
  values (email_add_code.purpose, email_add_code.address_hmac, email_add_code.ip_hmac,
          email_add_code.code_hmac, email_add_code.created_at, email_add_code.expires_at,
          email_add_code.user_id);
end
$$;

-- B132's email_newest_code with the person: another person's code for the address is never
-- found, so it can't be confirmed or spend that code's tries.
create function identity.email_newest_code(purpose text, address_hmac text, user_id uuid)
returns setof identity.email_codes
language sql security definer set search_path = '' as $$
  select c.* from identity.email_codes c
   where c.address_hmac = email_newest_code.address_hmac and c.purpose = email_newest_code.purpose
     and c.user_id is not distinct from email_newest_code.user_id
   order by c.created_at desc
   limit 1
     for update
$$;

-- The live person with this username, or null. Only the id.
create function identity.user_login_by_username(username text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from identity.users u
   where u.username = lower(btrim(user_login_by_username.username)) and u.deleted_at is null
$$;

-- The live person's login email, username and password hash, for log in and Me > Login.
create function identity.user_login_of(user_id uuid)
returns table (email text, username text, password_hash text)
language sql stable security definer set search_path = '' as $$
  select l.email, u.username, l.password_hash
    from identity.user_logins l
    join identity.users u on u.id = l.user_id and u.deleted_at is null
   where l.user_id = user_login_of.user_id
$$;

-- Counts and takes one try before the password is checked, so parallel tries can't pass the
-- lockout. 'ip_limited' or 'locked' takes nothing; else one row per name, which the API forgets
-- when the password is right. The rows of one try share a try_id: the IP cap counts tries, not
-- names. Names are locked one at a time (advisory lock per name).
create function identity.login_attempt_take(
  name_hmacs text[], ip_hmac text, at timestamptz, since timestamptz, name_limit integer,
  ip_limit integer
) returns table (outcome text, attempt_ids uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  name text;
  this_try uuid := gen_random_uuid();
begin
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

-- The password was right: the tries taken for it were not failures.
create function identity.login_attempt_forget(attempt_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  delete from identity.login_attempts a where a.id = any (login_attempt_forget.attempt_ids)
$$;

-- Clears the lockout of these names (a reset by emailed code proves the owner).
create function identity.login_attempts_clear(name_hmacs text[]) returns void
language sql security definer set search_path = '' as $$
  delete from identity.login_attempts a where a.name_hmac = any (login_attempts_clear.name_hmacs)
$$;

-- Ends the person's sessions and refresh tokens, except `keep` (the caller's own session; null
-- ends all). Granted to no one: only the definer functions below call it.
create function identity.end_other_sessions(person uuid, keep uuid) returns void
language sql set search_path = '' as $$
  delete from auth.refresh_tokens t
   where t.user_id = end_other_sessions.person::text
     and t.session_id is distinct from end_other_sessions.keep;
  delete from auth.sessions s
   where s.user_id = end_other_sessions.person and s.id is distinct from end_other_sessions.keep;
$$;

-- The person's own login change: who and what, no values and no business (ADR 0011).
-- Granted to no one: only the definer functions below call it.
create function identity.audit_login_change(person uuid, action text, table_name text)
returns void
language sql set search_path = '' as $$
  select audit.record(null, audit_login_change.person, audit_login_change.action,
                      audit_login_change.table_name, audit_login_change.person, null, null, null);
$$;

-- Saves a username (lower case) with its reserved HMAC, ends the person's other sessions and
-- writes the audit row. 'taken' when someone else has or had it (the person's own old name can be
-- taken back); 'gone' when the person is removed.
create function identity.save_username(
  user_id uuid, username text, name_hmac text, keep_session uuid
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  current_name text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('identity.reserved_usernames:' || save_username.name_hmac, 0));
  select u.username into current_name from identity.users u
   where u.id = save_username.user_id and u.deleted_at is null
     for update;
  if not found then
    return 'gone';
  end if;
  if current_name is not distinct from save_username.username then
    return 'saved';
  end if;
  begin
    insert into identity.reserved_usernames (name_hmac, user_id)
    values (save_username.name_hmac, save_username.user_id)
    on conflict on constraint reserved_usernames_pkey do nothing;
    if not found and not exists (
      select 1 from identity.reserved_usernames r
       where r.name_hmac = save_username.name_hmac and r.user_id = save_username.user_id) then
      return 'taken';
    end if;
    update identity.users u set username = save_username.username, updated_at = now()
     where u.id = save_username.user_id;
  exception when unique_violation then
    return 'taken';
  end;
  perform identity.end_other_sessions(save_username.user_id, save_username.keep_session);
  perform identity.audit_login_change(save_username.user_id, 'identity.users.username_change',
                                      'identity.users');
  return 'saved';
end
$$;

-- Saves a new password hash for a signed-in person who proved the current one, ends their other
-- sessions and writes the audit row. False when the person is gone.
create function identity.change_password(user_id uuid, password_hash text, keep_session uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update identity.user_logins l
     set password_hash = change_password.password_hash, updated_at = now()
    from identity.users u
   where l.user_id = change_password.user_id and u.id = l.user_id and u.deleted_at is null;
  if not found then
    return false;
  end if;
  perform identity.end_other_sessions(change_password.user_id, change_password.keep_session);
  perform identity.audit_login_change(change_password.user_id,
                                      'identity.user_logins.password_change',
                                      'identity.user_logins');
  return true;
end
$$;

-- Saves a new login email after its emailed code, ends the other sessions and writes the audit
-- row. The address is checked free again here: 'taken' when another person (live or removed)
-- has it, 'gone' when the person is removed. The old email is answered for the notice.
create function identity.change_login_email(user_id uuid, email text, keep_session uuid)
returns table (outcome text, old_email text)
language plpgsql security definer set search_path = '' as $$
declare
  old text;
begin
  select l.email into old
    from identity.user_logins l
    join identity.users u on u.id = l.user_id and u.deleted_at is null
   where l.user_id = change_login_email.user_id
     for update of l;
  if not found then
    return query select 'gone'::text, null::text;
    return;
  end if;
  begin
    update identity.user_logins l
       set email = lower(btrim(change_login_email.email)), updated_at = now()
     where l.user_id = change_login_email.user_id;
  exception when unique_violation then
    return query select 'taken'::text, null::text;
    return;
  end;
  perform identity.end_other_sessions(change_login_email.user_id, change_login_email.keep_session);
  perform identity.audit_login_change(change_login_email.user_id,
                                      'identity.user_logins.email_change',
                                      'identity.user_logins');
  return query select 'saved'::text, old;
end
$$;

-- Saves a new password after a right reset code (before the session is minted): ends every
-- session and refresh token of the person (there is no current one), clears the lockout of the
-- account's names (their HMACs from the API), and writes the login row and the audit row.
-- Code send and try counts stay. False when the person has no login (removed meanwhile).
create function identity.password_reset_save(user_id uuid, password_hash text, name_hmacs text[])
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update identity.user_logins l
     set password_hash = password_reset_save.password_hash, updated_at = now()
   where l.user_id = password_reset_save.user_id;
  if not found then
    return false;
  end if;
  perform identity.end_other_sessions(password_reset_save.user_id, null);
  delete from identity.login_attempts a where a.name_hmac = any (password_reset_save.name_hmacs);
  perform audit.record_login(password_reset_save.user_id, 'password_reset', null);
  perform identity.audit_login_change(password_reset_save.user_id,
                                      'identity.user_logins.password_reset',
                                      'identity.user_logins');
  return true;
end
$$;

-- B132's door, kept for an API still running during the rollout: now ends sessions too.
create or replace function identity.password_reset_save(user_id uuid, password_hash text)
returns boolean
language sql security definer set search_path = '' as $$
  select identity.password_reset_save(password_reset_save.user_id,
                                      password_reset_save.password_hash, '{}'::text[])
$$;

revoke execute on function
  identity.end_other_sessions(uuid, uuid), identity.audit_login_change(uuid, text, text)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function
  identity.email_add_code(text, text, text, text, timestamptz, timestamptz, uuid),
  identity.email_newest_code(text, text, uuid),
  identity.user_login_by_username(text), identity.user_login_of(uuid),
  identity.login_attempt_take(text[], text, timestamptz, timestamptz, integer, integer),
  identity.login_attempt_forget(uuid[]), identity.login_attempts_clear(text[]),
  identity.save_username(uuid, text, text, uuid),
  identity.change_password(uuid, text, uuid), identity.change_login_email(uuid, text, uuid),
  identity.password_reset_save(uuid, text, text[])
  from public, anon, authenticated;
grant execute on function
  identity.email_add_code(text, text, text, text, timestamptz, timestamptz, uuid),
  identity.email_newest_code(text, text, uuid),
  identity.user_login_by_username(text), identity.user_login_of(uuid),
  identity.login_attempt_take(text[], text, timestamptz, timestamptz, integer, integer),
  identity.login_attempt_forget(uuid[]), identity.login_attempts_clear(text[]),
  identity.save_username(uuid, text, text, uuid),
  identity.change_password(uuid, text, uuid), identity.change_login_email(uuid, text, uuid),
  identity.password_reset_save(uuid, text, text[])
  to jovi_api;
