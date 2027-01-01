-- What a tech keeps, before they start (B962): the preview answers from Accepted on for the job's own tech too.
-- It only reads: the close itself (jobs.close_check_as) still needs Arrived for a tech. Same signature, so the grants stay.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look

-- As 20261227090000, without the Arrived rule for the job's own tech.
create or replace function jobs.close_peek(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_peek.business, 'job.close') then
    raise exception 'only someone who closes jobs can preview a close'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_peek.job and j.business_id = close_peek.business and j.deleted_at is null;
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(close_peek.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if not jobs.can_close_done(current.status, true) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ready', 'tech_id', current.tech_id,
                            'job_percent', current.job_percent,
                            'tax_basis_points', current.tax_basis_points,
                            'job_type_percent',
                            jobs.job_type_percent(current.business_id, current.job_type_id))
         || identity.split_percents(close_peek.business, current.tech_id);
end
$$;
