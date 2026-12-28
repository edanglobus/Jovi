-- B901: what happened to one job, for the History tab. Reads jobs.job_events, which the job's trigger writes.
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
-- New function only.

-- {outcome: not_found | found, events: [{at, to, by_name}]}, newest first, the newest 200. Never the GPS point.
-- by_name is null when no person made the change or they are not in the business now.
create function jobs.job_history(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.can(job_history.business, 'job.view_all')
     or not exists (select 1 from jobs.jobs j
                     where j.id = job_history.job and j.business_id = job_history.business and j.deleted_at is null) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  return jsonb_build_object('outcome', 'found', 'events', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'at', e.occurred_at, 'to', e.to_status,
             'by_name', identity.live_member_name(job_history.business, e.user_id)) order by e.seq desc), '[]')
      from (select h.* from jobs.job_events h
             where h.business_id = job_history.business and h.job_id = job_history.job
             order by h.seq desc limit 200) e));
end
$$;

revoke execute on function jobs.job_history(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.job_history(uuid, uuid) to jovi_api;
