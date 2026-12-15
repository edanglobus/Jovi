-- Owner cancels a job a tech already took (B108, product spec F1 "cancel needs a reason and
-- notifies the tech", 8.6 "Cancel job"). Spec: agent-os/specs/2026-12-15-1700-cancel-taken-job

-- Door for jobs: closes a canceled job's offers. Open offers and the tech's accepted one answer
-- canceled; taken, declined and handed back stay. Granted to no one; only jobs.cancel_job calls
-- it, after it locked the job (job first, offers after, like every dispatch change).
create function dispatch.cancel_offers(job uuid) returns void
language sql set search_path = '' as $$
  update dispatch.job_offers o set answer = 'canceled', answered_at = now()
   where o.job_id = cancel_offers.job and (o.answer is null or o.answer = 'accepted');
$$;

-- Same function as 20261214142000, except: a taken job (accepted, on the way, arrived) cancels
-- too, keeps its tech_id and tells the tech (job_changed) unless the canceler holds the job; any
-- canceled job answers the job unchanged; offers close through dispatch.cancel_offers. No money
-- moves: amount, shares and ledger stay empty. Needs job.cancel and job.view_all. Answers
-- {outcome}: canceled {job, tech_notified} | illegal (done) | not_found.
create or replace function jobs.cancel_job(business uuid, job uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
  notified boolean := false;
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
                              'tech_notified', false);
  end if;
  if current.status not in ('new', 'offered', 'accepted', 'on_the_way', 'arrived') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  update jobs.jobs j set status = 'canceled', cancel_reason = btrim(cancel_job.reason),
         closed_at = now(), closed_by = auth.uid()
   where j.id = cancel_job.job
  returning * into current;
  perform dispatch.cancel_offers(cancel_job.job);
  if current.tech_id is not null and current.tech_id <> auth.uid() then
    notified := messaging.notify_job_changed(cancel_job.business, cancel_job.job, current.tech_id);
  end if;
  return jsonb_build_object('outcome', 'canceled', 'job', jobs.job_answer(current),
                            'tech_notified', notified);
end
$$;

drop function dispatch.cancel_open_offers(uuid);

revoke execute on function dispatch.cancel_offers(uuid), jobs.cancel_job(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function jobs.cancel_job(uuid, uuid, text) to jovi_api;
