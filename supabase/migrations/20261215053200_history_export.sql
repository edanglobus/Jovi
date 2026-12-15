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

-- The API records an export (it changes no row) through this narrow door, never raw audit.record:
-- the actor is the caller, the business must be theirs, the action is fixed and only the count
-- is kept, so an API bug can't write any other entry or one for another business.
create function audit.record_export(business uuid, jobs integer) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null
     or not coalesce(record_export.business = any (platform.my_business_ids()), false) then
    raise exception 'not a member of this business' using errcode = '42501';
  end if;
  if record_export.jobs is null or record_export.jobs < 0 then
    raise exception 'jobs must be a count' using errcode = '22023';
  end if;
  return audit.record(record_export.business, auth.uid(), 'export.run', 'jobs.jobs',
    gen_random_uuid(), null, jsonb_build_object('jobs', record_export.jobs), null);
end
$$;

revoke execute on function audit.record_export(uuid, integer)
  from public, anon, authenticated, service_role;
grant usage on schema audit to jovi_api;
grant execute on function audit.record_export(uuid, integer) to jovi_api;
