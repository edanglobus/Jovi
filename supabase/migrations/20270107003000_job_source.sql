-- B1050: where the customer came from, filled in while closing a job or after. jobs.edit_job is for an open job only.
-- Spec: agent-os/specs/2027-01-02-1030-source-after-close

-- Answers 'saved' or 'not_found'. Of any state. A job from a file stays as its file says; a copy of a passed job is refused by jobs.guard_copy.
create function jobs.set_lead_source(business uuid, job uuid, source text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(set_lead_source.business, 'job.close') then
    return 'not_found';
  end if;
  select * into current from jobs.jobs j
   where j.business_id = set_lead_source.business and j.id = set_lead_source.job and j.deleted_at is null
     and j.import_id is null
     and (j.tech_id = auth.uid() or platform.can(set_lead_source.business, 'job.view_all'))
     for update;
  if not found then
    return 'not_found';
  end if;
  if current.lead_source is distinct from set_lead_source.source then
    update jobs.jobs j set lead_source = set_lead_source.source
     where j.business_id = current.business_id and j.id = current.id;
  end if;
  return 'saved';
end
$$;

revoke execute on function jobs.set_lead_source(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function jobs.set_lead_source(uuid, uuid, text) to jovi_api;
