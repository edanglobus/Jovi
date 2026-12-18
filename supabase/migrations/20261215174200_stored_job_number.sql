-- B185: the job number for a close or correct answer stored before jobs answered it.
-- Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere
-- Keys live 24 hours; a retry in that window replays a stored answer without `number`. A tech
-- can no longer read a closed job, so the API asks through the key the caller already holds.
create function jobs.stored_job_number(business uuid, key uuid) returns integer
language sql stable security definer set search_path = '' as $$
  -- A job id that is not a uuid gives null, not an error.
  select j.number
    from platform.idempotency_keys k
    join jobs.jobs j on j.business_id = k.business_id
     and j.id = case when k.answer #>> '{job,id}'
                       ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                     then (k.answer #>> '{job,id}')::uuid end
   where k.business_id = stored_job_number.business and k.user_id = (select auth.uid())
     and k.key = stored_job_number.key
     and stored_job_number.business = any ((select platform.my_business_ids())::uuid[])
$$;

revoke execute on function jobs.stored_job_number(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function jobs.stored_job_number(uuid, uuid) to jovi_api;
