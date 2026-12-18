-- Take back or reassign a job at any open status, Arrived included; the tech on the job is told,
-- and the tech who gets it too, on a reassign and on a direct assign (B234, Edan #333).
-- Spec: agent-os/specs/2026-12-18-1800-take-back-any-status

-- Same function as 20261218160000, except an arrived job may also go back to new inside
-- jobs.take_back (the same jobs.taking_back flag, checked by jobs.guard_taking_back). Hand back
-- keeps its own from statuses, so a tech still can't give back an arrived job.
create or replace function jobs.check_status_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not jobs.is_legal_move(old.status, new.status)
       and not (new.status = 'new' and old.status in ('offered', 'accepted', 'on_the_way', 'arrived')
                and coalesce(current_setting('jobs.taking_back', true), '') = new.id::text) then
      raise exception 'a job cannot move from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end
$$;

-- Same function as 20261215203000, except: an arrived job can be taken back too, and the person
-- who gets the job on a reassign is told (job_changed, their setting and quiet hours apply)
-- unless they are the caller. Answers add new_tech_notified.
-- Answers {outcome}: taken_back {job, tech_notified, new_tech_notified} | unchanged {job,
-- tech_notified: false, new_tech_notified: false} (already where asked) | illegal | not_found |
-- bad_tech | tech_busy {busy_job_ids}.
create or replace function dispatch.take_back_job(business uuid, job uuid, tech uuid default null,
  allow_overlap boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  old_tech uuid;
  busy uuid[];
  answer jsonb;
  notified boolean := false;
  new_notified boolean := false;
begin
  if not platform.can(take_back_job.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can take one back'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(take_back_job.business, take_back_job.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  old_tech := (current ->> 'tech_id')::uuid;

  -- Retry safe: a job already where it was asked comes back as it is. The status check comes
  -- first, so a done or canceled job asked for its own tech is still illegal.
  if take_back_job.tech is null and current ->> 'status' = 'new' and old_tech is null then
    select jobs.job_answer(j) into answer from jobs.jobs j where j.id = take_back_job.job;
    return jsonb_build_object('outcome', 'unchanged', 'job', answer, 'tech_notified', false,
      'new_tech_notified', false);
  end if;
  if current ->> 'status' not in ('accepted', 'on_the_way', 'arrived') then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  if take_back_job.tech is not null and old_tech = take_back_job.tech then
    select jobs.job_answer(j) into answer from jobs.jobs j where j.id = take_back_job.job;
    return jsonb_build_object('outcome', 'unchanged', 'job', answer, 'tech_notified', false,
      'new_tech_notified', false);
  end if;

  if take_back_job.tech is not null then
    if not (take_back_job.tech = any (identity.accepter_ids(take_back_job.business))) then
      return jsonb_build_object('outcome', 'bad_tech');
    end if;
    perform dispatch.lock_tech_time(take_back_job.business, take_back_job.tech);
    if not coalesce(take_back_job.allow_overlap, false) then
      busy := jobs.tech_busy_job_ids(take_back_job.business, take_back_job.tech, take_back_job.job);
      if cardinality(busy) > 0 then
        return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
      end if;
    end if;
  end if;

  -- Null: the job moved since dispatch_view read it (the row lock is taken here).
  if jobs.take_back(take_back_job.job, old_tech, array['accepted', 'on_the_way', 'arrived']) is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  -- taken, not handed_back: the old tech's accept answers taken, and a later send to everyone
  -- offers the job to them again.
  update dispatch.job_offers o set answer = 'taken', answered_at = now()
   where o.business_id = take_back_job.business and o.job_id = take_back_job.job
     and o.tech_id = old_tech and o.answer = 'accepted';
  if take_back_job.tech is not null then
    answer := jobs.give_to(take_back_job.job, take_back_job.tech, array['new']);
  else
    select jobs.job_answer(j) into answer from jobs.jobs j where j.id = take_back_job.job;
  end if;
  if old_tech <> auth.uid() then
    notified := messaging.notify_job_changed(take_back_job.business, take_back_job.job, old_tech);
  end if;
  if take_back_job.tech <> auth.uid() then
    new_notified := messaging.notify_job_changed(take_back_job.business, take_back_job.job,
      take_back_job.tech);
  end if;
  return jsonb_build_object('outcome', 'taken_back', 'job', answer, 'tech_notified', notified,
    'new_tech_notified', new_notified);
end
$$;

-- Same function as 20261215081000, except the tech who gets the job is told (job_changed, their
-- setting and quiet hours apply) unless they are the caller ("I'll take it"). assigned answers
-- add tech_notified. Lock order: job row (dispatch_view) -> tech lock -> offers.
create or replace function dispatch.assign_job(business uuid, job uuid, tech uuid, allow_overlap boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  busy uuid[];
  given jsonb;
  notified boolean := false;
begin
  if not platform.can(assign_job.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can assign one'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(assign_job.business, assign_job.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current ->> 'status' not in ('new', 'offered') then
    return jsonb_build_object('outcome', 'not_open');
  end if;
  if not (assign_job.tech = any (identity.accepter_ids(assign_job.business))) then
    return jsonb_build_object('outcome', 'bad_tech');
  end if;
  -- Two assigns (or an assign and an accept) for one tech at once: the second waits here, then
  -- sees the first one's job.
  perform dispatch.lock_tech_time(assign_job.business, assign_job.tech);
  if not coalesce(assign_job.allow_overlap, false) then
    busy := jobs.tech_busy_job_ids(assign_job.business, assign_job.tech, assign_job.job);
    if cardinality(busy) > 0 then
      return jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', to_jsonb(busy));
    end if;
  end if;
  given := jobs.give_to(assign_job.job, assign_job.tech, array['new', 'offered']);
  update dispatch.job_offers o
     set answer = case when o.tech_id = assign_job.tech then 'accepted' else 'taken' end,
         answered_at = now()
   where o.job_id = assign_job.job and o.answer is null;
  if assign_job.tech <> auth.uid() then
    notified := messaging.notify_job_changed(assign_job.business, assign_job.job, assign_job.tech);
  end if;
  return jsonb_build_object('outcome', 'assigned', 'job', given, 'tech_notified', notified);
end
$$;
