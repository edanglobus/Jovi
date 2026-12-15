-- B27: Excel export of the filtered job list. No table change.
-- Spec: agent-os/specs/2026-12-15-0200-history-export

-- The business time zone for the export's Date column. Only a member of the business reads it;
-- anyone else gets null, the same answer as no such business.
create function analytics.business_time_zone(business uuid) returns text
language sql stable security definer set search_path = '' as $$
  select identity.business_time_zone(business_time_zone.business)
   where coalesce(business_time_zone.business = any (platform.my_business_ids()), false)
$$;

revoke execute on function analytics.business_time_zone(uuid)
  from public, anon, authenticated, service_role;
grant execute on function analytics.business_time_zone(uuid) to jovi_api;

-- The API records actions that change no row (an export: `export.run`) through the AuditLog port.
grant usage on schema audit to jovi_api;
grant execute on function audit.record(uuid, uuid, text, text, uuid, jsonb, jsonb, text)
  to jovi_api;
