-- Owner cancels a job before it is taken (B66, product spec F1 "cancel needs a reason", 8.6
-- "Cancel job"). Spec: agent-os/specs/2026-12-14-1420-owner-cancel-job

-- An offer of a job canceled before anyone took it is answered canceled.
alter table dispatch.job_offers drop constraint job_offers_answer_check;
alter table dispatch.job_offers
  add constraint job_offers_answer_check check (answer in ('accepted', 'declined', 'taken', 'canceled'));

-- Door for jobs: closes a job's open offers. Granted to no one; only jobs.cancel_job calls it,
-- after it locked the job (job first, offers after, like every dispatch change).
create function dispatch.cancel_open_offers(job uuid) returns void
language sql set search_path = '' as $$
  update dispatch.job_offers o set answer = 'canceled', answered_at = now()
   where o.job_id = cancel_open_offers.job and o.answer is null;
$$;

-- Cancels a new or offered job with a reason. Needs job.cancel and job.view_all (the answer is the
-- whole job, with address and notes; roles are per business, so one may hold only job.cancel).
-- Sending it again answers the job (no new event, the first reason stays). Answers {outcome}:
-- canceled {job} | illegal (taken or done: a taken job closes as customer canceled, B16, and keeps
-- status canceled with a tech_id) | not_found.
create function jobs.cancel_job(business uuid, job uuid, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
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
  if current.status = 'canceled' and current.tech_id is null then
    return jsonb_build_object('outcome', 'canceled', 'job', jobs.job_answer(current));
  end if;
  if current.status not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  update jobs.jobs j set status = 'canceled', cancel_reason = btrim(cancel_job.reason),
         closed_at = now(), closed_by = auth.uid()
   where j.id = cancel_job.job
  returning * into current;
  perform dispatch.cancel_open_offers(cancel_job.job);
  return jsonb_build_object('outcome', 'canceled', 'job', jobs.job_answer(current));
end
$$;

-- Same function as 20261214002000, except that a canceled offer answers not_found (was: taken).
create or replace function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.my_offer(accept_offer.business, accept_offer.job);
  if mine.id is null or mine.answer in ('declined', 'canceled') then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if mine.answer = 'accepted' then
    select jobs.job_answer(j) into given from jobs.jobs j
     where j.id = accept_offer.job and j.tech_id = auth.uid() and j.deleted_at is null
       and j.status in ('accepted', 'on_the_way', 'arrived');
    if given is null then
      return jsonb_build_object('outcome', 'not_found');
    end if;
  elsif mine.answer is null then
    given := jobs.give_to(accept_offer.job, auth.uid(), array['offered']);
  end if;
  if given is null then
    update dispatch.job_offers o set answer = 'taken', answered_at = now()
     where o.id = mine.id and o.answer is null;
    return jsonb_build_object('outcome', 'taken');
  end if;

  if mine.answer is null then
    update dispatch.job_offers o
       set answer = case when o.id = mine.id then 'accepted' else 'taken' end, answered_at = now()
     where o.job_id = accept_offer.job and o.answer is null;
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', customers.contact_by_id(accept_offer.business, (given ->> 'customer_id')::uuid));
end
$$;

revoke execute on function dispatch.cancel_open_offers(uuid), jobs.cancel_job(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function jobs.cancel_job(uuid, uuid, text) to jovi_api;
