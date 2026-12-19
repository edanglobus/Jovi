-- B268: the jobs export's and the compare export's own audit doors, called by the API before the
-- file is built (as audit.record_settlement_export, B265). The actor is the caller and only the
-- count is kept (ADR 0011). Each right is checked live; else 42501 (API: 403).
-- audit.record_export stays for now so an API still running during the deploy keeps working.
-- Spec: agent-os/specs/2026-12-19-0230-export-audit-doors

-- Jobs: export.run, or no job.view_all (the list then held only the caller's own jobs; 8.6 tech:
-- own only). Someone who sees every job without export.run (8.6 dispatcher: no) is refused.
create function audit.record_jobs_export(business uuid, jobs integer)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null
     or not coalesce(record_jobs_export.business = any (platform.my_business_ids()), false)
     or not (platform.can(record_jobs_export.business, 'export.run')
             or not platform.can(record_jobs_export.business, 'job.view_all')) then
    raise exception 'only someone who may export these jobs records the export'
      using errcode = 'insufficient_privilege';
  end if;
  if record_jobs_export.jobs is null or record_jobs_export.jobs < 0 then
    raise exception 'jobs must be a count' using errcode = 'invalid_parameter_value';
  end if;
  return audit.record(record_jobs_export.business, auth.uid(), 'export.run', 'jobs.jobs',
    gen_random_uuid(), null, jsonb_build_object('jobs', record_jobs_export.jobs), null);
end
$$;

-- Compare: the route's three rights, live.
create function audit.record_compare_export(business uuid, jobs integer)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null
     or not coalesce(record_compare_export.business = any (platform.my_business_ids()), false)
     or not (platform.can(record_compare_export.business, 'export.run')
             and platform.can(record_compare_export.business, 'job.view_all')
             and platform.can(record_compare_export.business, 'analytics.view_all')) then
    raise exception 'only someone who may export a compare records it'
      using errcode = 'insufficient_privilege';
  end if;
  if record_compare_export.jobs is null or record_compare_export.jobs < 0 then
    raise exception 'jobs must be a count' using errcode = 'invalid_parameter_value';
  end if;
  return audit.record(record_compare_export.business, auth.uid(), 'export.run',
    'analytics.monthly_stats', gen_random_uuid(), null,
    jsonb_build_object('jobs', record_compare_export.jobs), null);
end
$$;

revoke execute on function audit.record_jobs_export(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function audit.record_jobs_export(uuid, integer) to jovi_api;
revoke execute on function audit.record_compare_export(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function audit.record_compare_export(uuid, integer) to jovi_api;
