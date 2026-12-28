-- B902, B903: what the job page of the new look reads next to the job. Spec: agent-os/specs/2026-12-28-1400-servlex-look
-- New functions only.

-- For who sees every job: since when a job is late (the rule of Today, jobs.late_since), and the phone of the tech
-- who has it, for who may manage the team. Both null for a job nobody has, a closed one, and any other caller.
create function jobs.job_now(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'late_since', jobs.late_since(j.status, jobs.job_start(j.scheduled_at, j.created_at),
                                         j.status_changed_at, now()),
           'tech_phone', case when j.status in ('accepted', 'on_the_way', 'arrived')
                                   and platform.can(job_now.business, 'team.manage')
                              then identity.member_phone(j.business_id, j.tech_id) end)
    from jobs.jobs j
   where j.id = job_now.job and j.business_id = job_now.business and j.deleted_at is null
     and platform.can(job_now.business, 'job.view_all');
$$;

revoke execute on function jobs.job_now(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.job_now(uuid, uuid) to jovi_api;

-- [{to, at}] of the caller's own active job, oldest first. [] for any other job. Counts from when the job became
-- theirs: what another tech did before is not theirs to see. Never who, and never the GPS point.
create function jobs.own_step_times(business uuid, job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select j.business_id, j.id, j.accepted_at as since
      from jobs.jobs j
     where j.id = own_step_times.job and j.business_id = own_step_times.business
       and j.deleted_at is null and j.tech_id = (select auth.uid())
       and j.status in ('accepted', 'on_the_way', 'arrived') and j.accepted_at is not null
       and platform.can(own_step_times.business, 'job.update_status')
  ), passed as (
    select 'accepted' as step, m.since as at from mine m
    union all
    select e.to_status, max(e.occurred_at)
      from mine m
      join jobs.job_events e on e.business_id = m.business_id and e.job_id = m.id
     where e.to_status in ('on_the_way', 'arrived') and e.occurred_at >= m.since
     group by e.to_status
  )
  select coalesce(jsonb_agg(jsonb_build_object('to', p.step, 'at', p.at) order by p.at), '[]') from passed p;
$$;

revoke execute on function jobs.own_step_times(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function jobs.own_step_times(uuid, uuid) to jovi_api;
