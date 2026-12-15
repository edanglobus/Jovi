-- Edit a job before it closes (B85, product spec F1 "free edit before accept; edit after accept
-- notifies the tech", 8.6 "Create and assign jobs"). Spec: agent-os/specs/2026-12-15-1030-edit-job

-- Door for jobs: saves a job_changed notification for the job's tech (honors their setting) and,
-- when it should push now, a NotificationSaved outbox row in the same transaction (B76). Answers
-- true when a row was saved. Not security definer: only jobs.edit_job calls it, as the owner.
create function messaging.notify_job_changed(business uuid, job uuid, tech uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  saved messaging.notifications;
begin
  saved := messaging.record(notify_job_changed.business, notify_job_changed.tech, 'job_changed',
                            notify_job_changed.job);
  if saved.id is null then
    return false;
  end if;
  perform messaging.queue_pushes(
    jsonb_build_object('notifications', jsonb_build_array(messaging.sent_answer(saved))));
  return true;
end
$$;

-- Changes a job not yet closed. `changes` holds only the keys sent, named like the columns
-- (address, job_type_id, custom_fields, scheduled_at, urgent, quoted_price_cents, lead_source,
-- notes); null clears. Needs job.create and job.view_all (the answer is the whole job). Writes
-- only when a value differs. After a real change of a taken job (accepted, on the way, arrived),
-- its tech gets job_changed, unless the editor holds the job. Answers {outcome}:
-- edited {job, tech_notified} | illegal (done, canceled) | not_found | unknown_job_type |
-- scheduled_in_past (a changed time more than 5 minutes before now, SCHEDULED_AT_GRACE_MINUTES).
create function jobs.edit_job(business uuid, job uuid, changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  wanted jobs.jobs;
  notified boolean := false;
begin
  if not platform.can(edit_job.business, 'job.create')
     or not platform.can(edit_job.business, 'job.view_all') then
    raise exception 'only someone who creates jobs and sees every job can edit one'
      using errcode = 'insufficient_privilege';
  end if;
  select * into current from jobs.jobs j
   where j.id = edit_job.job and j.business_id = edit_job.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status in ('done', 'canceled') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  wanted := current;
  if changes ? 'address' then wanted.address := btrim(changes ->> 'address'); end if;
  if changes ? 'job_type_id' then wanted.job_type_id := (changes ->> 'job_type_id')::uuid; end if;
  if changes ? 'custom_fields' then wanted.custom_fields := changes -> 'custom_fields'; end if;
  if changes ? 'scheduled_at' then
    wanted.scheduled_at := (changes ->> 'scheduled_at')::timestamptz;
  end if;
  if changes ? 'urgent' then wanted.urgent := (changes ->> 'urgent')::boolean; end if;
  if changes ? 'quoted_price_cents' then
    wanted.quoted_price_cents := (changes ->> 'quoted_price_cents')::integer;
  end if;
  if changes ? 'lead_source' then wanted.lead_source := changes ->> 'lead_source'; end if;
  if changes ? 'notes' then wanted.notes := nullif(btrim(changes ->> 'notes'), ''); end if;

  if changes ? 'job_type_id'
     and not exists (select 1 from jobs.job_types t
                      where t.id = wanted.job_type_id and t.business_id = edit_job.business
                        and t.deleted_at is null) then
    return jsonb_build_object('outcome', 'unknown_job_type');
  end if;
  -- Only a changed time: an old past time left as it is stays.
  if wanted.scheduled_at is distinct from current.scheduled_at
     and wanted.scheduled_at < now() - interval '5 minutes' then
    return jsonb_build_object('outcome', 'scheduled_in_past');
  end if;

  if (wanted.address, wanted.job_type_id, wanted.custom_fields, wanted.scheduled_at, wanted.urgent,
      wanted.quoted_price_cents, wanted.lead_source, wanted.notes)
     is not distinct from
     (current.address, current.job_type_id, current.custom_fields, current.scheduled_at,
      current.urgent, current.quoted_price_cents, current.lead_source, current.notes) then
    return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                              'tech_notified', false);
  end if;

  update jobs.jobs j
     set address = wanted.address, job_type_id = wanted.job_type_id,
         custom_fields = wanted.custom_fields, scheduled_at = wanted.scheduled_at,
         urgent = wanted.urgent, quoted_price_cents = wanted.quoted_price_cents,
         lead_source = wanted.lead_source, notes = wanted.notes
   where j.id = edit_job.job
  returning * into current;

  if current.status in ('accepted', 'on_the_way', 'arrived') and current.tech_id is not null
     and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(edit_job.business, edit_job.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'edited', 'job', jobs.job_answer(current),
                            'tech_notified', notified);
end
$$;

revoke execute on function messaging.notify_job_changed(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function jobs.edit_job(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function jobs.edit_job(uuid, uuid, jsonb) to jovi_api;
