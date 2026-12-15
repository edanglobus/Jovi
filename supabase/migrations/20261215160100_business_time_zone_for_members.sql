-- B164: the business time zone for every active member, so the phone shows dates in it.
-- Spec: agent-os/specs/2026-12-15-1150-business-time-zone. No table change.

-- Same rule as analytics.business_time_zone (B27), in identity's own schema: only an active
-- member of a live business reads it; anyone else gets null, the same answer as no such business.
create function identity.member_time_zone(business uuid) returns text
language sql stable security definer set search_path = '' as $$
  select identity.business_time_zone(member_time_zone.business)
   where coalesce(member_time_zone.business = any (platform.my_business_ids()), false)
$$;

revoke execute on function identity.member_time_zone(uuid)
  from public, anon, authenticated, service_role;
grant execute on function identity.member_time_zone(uuid) to jovi_api;
