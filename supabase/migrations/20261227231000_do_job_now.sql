-- B764: "Do it now" on Today. A taken job's planned time becomes now.
-- Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs

-- For the job's own tech, or someone who may edit jobs. A tech may set no other time, so this is not
-- jobs.edit_job. `seen_tech`: whose job the person saw it as; another one now changes nothing. The
-- status stays: On my way is its own press. Lock order as edit_job: job row, then the tech's time.
create function jobs.do_job_now(business uuid, job uuid, seen_tech uuid, allow_overlap boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  edits boolean := platform.can(do_job_now.business, 'job.create')
                   and platform.can(do_job_now.business, 'job.view_all');
  starts timestamptz := date_trunc('minute', now());
  busy uuid[];
  notified boolean := false;
begin
  if not edits and not platform.can(do_job_now.business, 'job.update_status') then
    raise exception 'only the tech of a job, or someone who edits jobs, can do it now'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = do_job_now.job and j.business_id = do_job_now.business and j.deleted_at is null
     and (edits or j.tech_id = auth.uid())
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status <> 'accepted' then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  if current.tech_id is distinct from do_job_now.seen_tech then
    return jsonb_build_object('outcome', 'job_tech_changed');
  end if;
  -- A second press, or its time came: nothing to change and nobody to tell.
  if jobs.job_start(current.scheduled_at, current.created_at) <= now() then
    return jsonb_build_object('outcome', 'saved', 'tech_notified', false);
  end if;

  perform dispatch.lock_tech_time(do_job_now.business, current.tech_id);
  if not coalesce(do_job_now.allow_overlap, false) then
    busy := jobs.tech_busy_job_ids_at(do_job_now.business, current.tech_id, do_job_now.job, starts,
                                      current.duration_minutes);
    if cardinality(busy) > 0 then
      return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
    end if;
  end if;
  update jobs.jobs j set scheduled_at = starts where j.id = do_job_now.job;
  perform dispatch.move_link_ends(do_job_now.business, do_job_now.job);
  if current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(do_job_now.business, do_job_now.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'saved', 'tech_notified', notified);
end
$$;

revoke execute on function jobs.do_job_now(uuid, uuid, uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function jobs.do_job_now(uuid, uuid, uuid, boolean) to jovi_api;
