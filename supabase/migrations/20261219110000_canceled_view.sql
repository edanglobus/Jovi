-- B244: the tech reads their own job the owner canceled: number, business, job type, start,
-- cancel time and reason. Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job

-- Needs job.update_status, checked live (like jobs.work_view). Only the job's own tech, only a
-- canceled live job someone else closed (their own Customer canceled close, or an owner who held
-- the job, gets not_found). No customer details, amount or shares (8.6). The reason is word for
-- word, null once B161 erased it.
-- Answers {outcome}: found {canceled_job: id, number, business_name, job_type, start,
-- canceled_at, reason} | not_found. A missing job_types row (inner join) also answers not_found.
create function jobs.canceled_view(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  answer jsonb;
begin
  if not platform.can(canceled_view.business, 'job.update_status') then
    raise exception 'only someone who works jobs reads a canceled job'
      using errcode = 'insufficient_privilege';
  end if;
  select jsonb_build_object(
           'id', j.id,
           'number', j.number,
           'business_name', identity.business_name(j.business_id),
           'job_type', jsonb_build_object('name', t.name, 'icon', t.icon),
           'start', coalesce(j.scheduled_at, j.created_at),
           'canceled_at', j.closed_at,
           'reason', j.cancel_reason)
    into answer
    from jobs.jobs j
    join jobs.job_types t on t.business_id = j.business_id and t.id = j.job_type_id
   where j.id = canceled_view.job and j.business_id = canceled_view.business
     and j.deleted_at is null and j.tech_id = (select auth.uid()) and j.status = 'canceled'
     and j.closed_by is distinct from (select auth.uid());
  if answer is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'canceled_job', answer);
end
$$;

revoke execute on function jobs.canceled_view(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.canceled_view(uuid, uuid) to jovi_api;
