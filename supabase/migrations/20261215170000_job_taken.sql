-- The office hears when a tech takes a job (B72, F17 "Owner: job taken").
-- Spec: agent-os/specs/2026-12-15-1600-more-notifications

-- F17 for the office: one job_taken for each job.assign holder except the tech, and a
-- NotificationSaved outbox row for each that may push (quiet hours hold non-urgent ones), in the
-- accept's transaction. Answers how many were written. Granted to no one: only
-- dispatch.accept_offer calls it.
create function messaging.notify_job_taken(business uuid, job uuid, tech uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  foreach holder in array identity.permission_holder_ids(notify_job_taken.business, 'job.assign') loop
    continue when holder = notify_job_taken.tech;
    saved := messaging.record(notify_job_taken.business, holder, 'job_taken', notify_job_taken.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return messaging.queue_pushes(jsonb_build_object('notifications', made));
end
$$;

-- Same function as 20261215102500, except the first accept notifies the office (job_taken). A
-- repeat accept, taken or not_found notifies no one.
create or replace function dispatch.accept_offer(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine dispatch.job_offers;
  given jsonb;
begin
  mine := dispatch.my_offer(accept_offer.business, accept_offer.job);
  if mine.id is null or mine.answer in ('declined', 'canceled', 'handed_back') then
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
    perform dispatch.lock_tech_time(accept_offer.business, auth.uid());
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
    perform messaging.notify_job_taken(accept_offer.business, accept_offer.job, auth.uid());
  end if;
  return jsonb_build_object('outcome', 'accepted', 'job', given,
    'customer', customers.contact_by_id(accept_offer.business, (given ->> 'customer_id')::uuid));
end
$$;

revoke execute on function messaging.notify_job_taken(uuid, uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
