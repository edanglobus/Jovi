-- Supabase direct path (B37): passwords live only in identity.user_logins as Argon2id hashes,
-- checked by the API with the lockout. GoTrue keeps its own in auth.users.encrypted_password, so
-- a client could set one there (or sign in with it) past the lockout. A trigger refuses any
-- non-empty value; GoTrue writes '' for a user made without a password (ADR 0015).
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build")

create function identity.refuse_auth_password() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(new.encrypted_password, '') <> '' then
    raise exception 'passwords are kept by the Jovi API, not Supabase Auth'
      using errcode = '42501';
  end if;
  return new;
end
$$;

revoke execute on function identity.refuse_auth_password()
  from public, anon, authenticated, service_role, jovi_api;

create trigger refuse_password before insert or update of encrypted_password on auth.users
  for each row execute function identity.refuse_auth_password();
