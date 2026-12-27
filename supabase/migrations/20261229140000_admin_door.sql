-- The admin door (B680, ADR 0025): who may open the admin page, and the 2-step code the database
-- checks by itself. Spec: agent-os/specs/2026-12-26-2140-admin-door

-- Ids only. Rows are added only by hand in the SQL editor (infra/README.md). The id is the login's,
-- not identity.users: an admin with no business has no row there.
create table platform.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table platform.admins enable row level security;
revoke all on platform.admins from public, anon, authenticated, service_role, jovi_api;

-- plpgsql, here and below: a missing column of Auth's own tables fails the call, not the migration.
create function platform.has_code_device(person uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from auth.mfa_factors f
                  where f.user_id = has_code_device.person
                    and f.factor_type = 'totp' and f.status = 'verified');
end
$$;

-- The code comes before the row: else whoever has only the password could set up the code.
create function platform.admin_has_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not platform.has_code_device(new.user_id) then
    raise exception 'this login has no confirmed device: set up the code of the admin page first'
      using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger admin_has_code before insert or update on platform.admins
  for each row execute function platform.admin_has_code();

-- False for a login with no identity.users row. Granted to no one.
create function identity.is_deleted_account(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from identity.users u
                  where u.id = is_deleted_account.person and u.deleted_at is not null)
$$;

-- Banning the login in the Supabase dashboard shuts the door too.
create function platform.is_admin() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from platform.admins a join auth.users l on l.id = a.user_id
                  where a.user_id = auth.uid()
                    and (l.banned_until is null or l.banned_until <= now()))
     and not identity.is_deleted_account(auth.uid());
end
$$;

-- Every admin function calls this first, with the session id of the caller's token. It believes
-- nothing the API says about the code: it reads Auth's own records. Answers until when the code is good.
create function platform.check_admin(session_id uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  good_until timestamptz;
begin
  if not platform.is_admin() then
    raise exception 'not_admin' using errcode = 'insufficient_privilege';
  end if;
  -- updated_at: Auth moves it with each new code, created_at stays at the first one. The log in is
  -- 'otp' (ADR 0015), so only 'totp' is the code. factor_id: the device of the session's last code. It must still be there:
  -- one Auth version leaves a session at aal2 after its device was deleted.
  select max(c.updated_at) + interval '12 hours' into good_until
    from auth.sessions s
    join auth.mfa_amr_claims c on c.session_id = s.id and c.authentication_method = 'totp'
    join auth.mfa_factors f on f.id = s.factor_id and f.user_id = s.user_id
     and f.factor_type = 'totp' and f.status = 'verified'
   where s.id = check_admin.session_id
     and s.user_id = auth.uid()
     and s.aal = 'aal2'
     and (s.not_after is null or s.not_after > now());
  if good_until is null or good_until < now() then
    raise exception 'second_step_needed' using errcode = 'insufficient_privilege';
  end if;
  return good_until;
end
$$;

revoke execute on function platform.has_code_device(uuid), platform.admin_has_code(),
  identity.is_deleted_account(uuid), platform.is_admin(), platform.check_admin(uuid)
  from public, anon, authenticated, service_role;
grant execute on function platform.is_admin(), platform.check_admin(uuid) to jovi_api;
