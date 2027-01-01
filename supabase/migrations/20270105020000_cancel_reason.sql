-- Why a job was canceled, for who sees every job and the customers: the reason is typed by a person and can name
-- them. Null on any other job. Read beside jobs.job_detail.
-- Spec: agent-os/specs/2027-01-01-2030-qa-new-look

create function jobs.cancel_reason(business uuid, job uuid) returns text
language sql stable security definer set search_path = '' as $$
  select j.cancel_reason
    from jobs.jobs j
   where j.id = cancel_reason.job and j.business_id = cancel_reason.business and j.deleted_at is null
     and j.status = 'canceled'
     and platform.can(cancel_reason.business, 'job.view_all')
     and platform.can(cancel_reason.business, 'customer.view');
$$;

revoke execute on function jobs.cancel_reason(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.cancel_reason(uuid, uuid) to jovi_api;
