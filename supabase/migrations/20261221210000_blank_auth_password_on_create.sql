-- B37 fix: hosted Supabase Auth stores a random password hash for every new user, even when none is
-- given, so refusing any non-empty value on insert broke every sign-up ("Database error creating new
-- user"). On insert the hash is now blanked, so GoTrue still holds no usable password. An update
-- that changes it to a non-empty value is still refused (passwords live in identity.user_logins).
-- Spec: agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build")

create or replace function identity.refuse_auth_password() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.encrypted_password := '';
    return new;
  end if;
  -- Only a change to a non-empty value: GoTrue may rewrite the column unchanged on other updates.
  if new.encrypted_password is distinct from old.encrypted_password
     and coalesce(new.encrypted_password, '') <> '' then
    raise exception 'passwords are kept by the Jovi API, not Supabase Auth'
      using errcode = '42501';
  end if;
  return new;
end
$$;
