-- B15: the tech reads the job they work (accepted, on the way, arrived) with who to call.
-- Spec: agent-os/specs/2026-12-14-1520-tech-job-screens

-- Needs job.update_status, checked live (a disabled or removed person is refused). Only the
-- job's own tech, and only while it is active (8.6: customer details only on the tech's own
-- active job; B25 adds the 24 hours after close). Works for direct assign too (no offer).
-- Answers {outcome}: found {job, job_type: name and icon, customer: name and phone} | not_found.
create function jobs.work_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine jobs.jobs;
  kind jsonb;
  contact jsonb;
begin
  if not platform.can(work_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a work view'
      using errcode = 'insufficient_privilege';
  end if;
  select * into mine from jobs.jobs j
   where j.id = work_view.job and j.business_id = work_view.business and j.deleted_at is null
     and j.tech_id = auth.uid() and j.status in ('accepted', 'on_the_way', 'arrived');
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('name', t.name, 'icon', t.icon) into kind from jobs.job_types t
   where t.business_id = mine.business_id and t.id = mine.job_type_id;
  contact := customers.contact_by_id(mine.business_id, mine.customer_id);
  -- An erased customer (B59) or a lost job type: nothing to work from, not a broken answer.
  if kind is null or contact is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(mine), 'job_type', kind,
    'customer', contact);
end
$$;

revoke execute on function jobs.work_view(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.work_view(uuid, uuid) to jovi_api;
