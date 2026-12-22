-- B411: the hourly cap and the resend wait of emailed codes count per purpose, so a stranger's
-- password resets can't block a person's account deletion code. The IP and day counts stay shared.
-- The version without a purpose stays for the API that runs during a deploy.
-- Spec: agent-os/specs/2026-12-22-2104-email-code-caps

-- by_address and last_to_address_at read one purpose; by_ip and today read every purpose.
create function identity.email_send_counts(
  purpose text, address_hmac text, ip_hmac text, hour_ago timestamptz, day_start timestamptz
) returns table (by_ip bigint, by_address bigint, today bigint, last_to_address_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('identity.email_codes', 0));
  return query
  select count(*) filter (where c.ip_hmac = email_send_counts.ip_hmac
                            and c.created_at > email_send_counts.hour_ago),
         count(*) filter (where c.address_hmac = email_send_counts.address_hmac
                            and c.purpose = email_send_counts.purpose
                            and c.created_at > email_send_counts.hour_ago),
         count(*) filter (where c.created_at >= email_send_counts.day_start),
         max(c.created_at) filter (where c.address_hmac = email_send_counts.address_hmac
                                     and c.purpose = email_send_counts.purpose)
    from identity.email_codes c
   where c.created_at >= least(email_send_counts.hour_ago, email_send_counts.day_start);
end
$$;

revoke execute on function
  identity.email_send_counts(text, text, text, timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function
  identity.email_send_counts(text, text, text, timestamptz, timestamptz)
  to jovi_api;
