-- Owner takes back or reassigns a job a tech already took (B109, product spec F1 direct assign,
-- F11 Unassigned and overlap warning, F17 "change or cancel on my job").
-- Spec: agent-os/specs/2026-12-15-1947-take-back-job

-- Takes an accepted or on the way job from its tech: to Unassigned (tech null) or straight to
-- another person (a direct assign, no accept step). Needs job.assign. Lock order as
-- dispatch.assign_job: job row (dispatch_view) -> tech time -> offers. Every refusal comes
-- before any write. The old tech gets job_changed unless they are the caller. No money moves.
-- Answers {outcome}: taken_back {job, tech_notified} | unchanged {job, tech_notified: false}
-- (already where asked) | illegal | not_found | bad_tech | tech_busy {busy_job_ids}.
create function dispatch.take_back_job(business uuid, job uuid, tech uuid default null,
  allow_overlap boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  old_tech uuid;
  busy uuid[];
  answer jsonb;
  notified boolean := false;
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
  -- first, so an arrived, done or canceled job asked for its own tech is still illegal.
  if take_back_job.tech is null and current ->> 'status' = 'new' and old_tech is null then
    select jobs.job_answer(j) into answer from jobs.jobs j where j.id = take_back_job.job;
    return jsonb_build_object('outcome', 'unchanged', 'job', answer, 'tech_notified', false);
  end if;
  if current ->> 'status' not in ('accepted', 'on_the_way') then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  if take_back_job.tech is not null and old_tech = take_back_job.tech then
    select jobs.job_answer(j) into answer from jobs.jobs j where j.id = take_back_job.job;
    return jsonb_build_object('outcome', 'unchanged', 'job', answer, 'tech_notified', false);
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
  if jobs.take_back(take_back_job.job, old_tech, array['accepted', 'on_the_way']) is null then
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
  return jsonb_build_object('outcome', 'taken_back', 'job', answer, 'tech_notified', notified);
end
$$;

revoke execute on function dispatch.take_back_job(uuid, uuid, uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.take_back_job(uuid, uuid, uuid, boolean) to jovi_api;
