-- B407: the fresh read behind a repeated close or correct (same Idempotency-Key).
-- Spec: agent-os/specs/2026-12-22-2106-repeat-write-rights
-- A repeat answers the job as it is now, through the caller's rights of now, not the stored first
-- answer. No lock and no write. jobs.stored_job_number stays for the version still running.

-- Same rights as jobs.close_check: job.close, and the caller's own job or job.view_all. Answers
-- {outcome}: found {job, close} | not_found (an open job too).
create function jobs.closed_job(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(closed_job.business, 'job.close') then
    raise exception 'only someone who closes jobs can read a close again'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = closed_job.job and j.business_id = closed_job.business and j.deleted_at is null
     and j.status in ('done', 'canceled');
  if not found or (current.tech_id is distinct from auth.uid()
                   and not platform.can(closed_job.business, 'job.view_all')) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(current),
                            'close', jobs.close_answer(current));
end
$$;

-- Same rights as jobs.correct_check: job.change_amount_after_close, any job of the business.
-- Answers {outcome}: found {job, close} | not_found (a job that is not done too).
create function jobs.corrected_job(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(corrected_job.business, 'job.change_amount_after_close') then
    raise exception 'only someone who changes amounts after close can read a correction again'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = corrected_job.job and j.business_id = corrected_job.business
     and j.deleted_at is null and j.status = 'done';
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'job', jobs.job_answer(current),
                            'close', jobs.close_answer(current));
end
$$;

revoke execute on function jobs.closed_job(uuid, uuid), jobs.corrected_job(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function jobs.closed_job(uuid, uuid), jobs.corrected_job(uuid, uuid) to jovi_api;
