-- B219: when the owner cancels a job no tech took yet, each tech with an open offer hears "Job no
-- longer available" (offer_canceled; Edan, #294). Quiet hours apply.
-- Spec: agent-os/specs/2026-12-18-1900-cancel-tells-offered

-- Same list as notificationCategories in @jovi/shared, plus offer_canceled (tech).
create or replace function messaging.is_category(category text) returns boolean
language sql immutable set search_path = '' as $$
  select is_category.category in ('job_offer', 'job_reminder', 'job_changed', 'week_closed',
    'fix_answered', 'offer_canceled', 'job_taken', 'job_not_taken', 'job_handed_back',
    'fix_requested', 'job_closed', 'job_stuck', 'evening_summary')
$$;

-- One offer_canceled for each tech given (honors their setting), and a NotificationSaved outbox
-- row for each that may push (quiet hours hold non-urgent ones), in the cancel's transaction.
-- Answers how many were written. Granted to no one: only jobs.cancel_job calls it.
create function messaging.notify_offer_canceled(business uuid, job uuid, techs uuid[]) returns integer
language plpgsql set search_path = '' as $$
declare
  tech uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach tech in array coalesce(notify_offer_canceled.techs, '{}') loop
    saved := messaging.record(notify_offer_canceled.business, tech, 'offer_canceled',
                              notify_offer_canceled.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

revoke execute on function messaging.notify_offer_canceled(uuid, uuid, uuid[])
  from public, anon, authenticated, service_role, jovi_api;

-- Same function as 20261215180000, except a job not taken yet (new, offered) tells each tech with
-- an open offer, bar the caller (offer_canceled); the techs are read before the offers close.
-- Answers {outcome}: canceled {job, tech_notified, offers_notified} | illegal (done) | not_found.
create or replace function jobs.cancel_job(business uuid, job uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  notified boolean := false;
  offered uuid[] := '{}';
  offers_notified integer := 0;
begin
  if not platform.can(cancel_job.business, 'job.cancel')
     or not platform.can(cancel_job.business, 'job.view_all') then
    raise exception 'only someone who cancels jobs can cancel one'
      using errcode = 'insufficient_privilege';
  end if;
  if cancel_job.reason is null or length(btrim(cancel_job.reason)) not between 1 and 300 then
    raise exception 'a cancel needs a reason of 1 to 300 characters'
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = cancel_job.job and j.business_id = cancel_job.business and j.deleted_at is null
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = 'canceled' then
    return jsonb_build_object('outcome', 'canceled', 'job', jobs.job_answer(current),
                              'tech_notified', false, 'offers_notified', 0);
  end if;
  if current.status not in ('new', 'offered', 'accepted', 'on_the_way', 'arrived') then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- Edan (#294): only a job not taken yet tells its offered techs.
  if current.status in ('new', 'offered') then
    offered := array_remove(dispatch.open_offer_tech_ids(cancel_job.business, cancel_job.job),
                            auth.uid());
  end if;

  update jobs.jobs j set status = 'canceled', cancel_reason = btrim(cancel_job.reason),
         closed_at = now(), closed_by = auth.uid()
   where j.id = cancel_job.job
  returning * into current;
  perform dispatch.cancel_offers(cancel_job.job);
  if current.tech_id is not null and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(cancel_job.business, cancel_job.job, current.tech_id);
  end if;
  offers_notified := messaging.notify_offer_canceled(cancel_job.business, cancel_job.job, offered);
  return jsonb_build_object('outcome', 'canceled', 'job', jobs.job_answer(current),
                            'tech_notified', notified, 'offers_notified', offers_notified);
end
$$;

revoke execute on function jobs.cancel_job(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function jobs.cancel_job(uuid, uuid, text) to jovi_api;
