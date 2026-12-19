-- B281: the log in at the end of forgot password sends the device id. The reset's login row
-- keeps the device HMAC (from the API, never the raw id), and audit.record_login applies B262's
-- new device rules to it, so a reset from a new device makes the new_device_login notice.
-- Spec: agent-os/specs/2026-12-19-1145-reset-device-id

-- Same as the three-argument door (20261219210000_password_login), plus the device HMAC.
create function identity.password_reset_save(user_id uuid, password_hash text, name_hmacs text[],
                                             device_hmac text)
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
  perform audit.record_login(password_reset_save.user_id, 'password_reset',
                             password_reset_save.device_hmac);
  perform identity.audit_login_change(password_reset_save.user_id,
                                      'identity.user_logins.password_reset',
                                      'identity.user_logins');
  return true;
end
$$;

-- The three-argument door stays for an API still running during the rollout: no device.
create or replace function identity.password_reset_save(user_id uuid, password_hash text,
                                                        name_hmacs text[])
returns boolean
language sql security definer set search_path = '' as $$
  select identity.password_reset_save(password_reset_save.user_id,
                                      password_reset_save.password_hash,
                                      password_reset_save.name_hmacs, null::text)
$$;

revoke execute on function identity.password_reset_save(uuid, text, text[], text)
  from public, anon, authenticated, service_role;
grant execute on function identity.password_reset_save(uuid, text, text[], text) to jovi_api;
-- The old door was never revoked from service_role (20261219210000); close it the same way.
revoke execute on function identity.password_reset_save(uuid, text, text[]) from service_role;
