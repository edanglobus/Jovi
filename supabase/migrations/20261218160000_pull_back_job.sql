-- Undo on the "Job sent" toast (B233, Edan #219): pull the offers or the assignment back, the job
-- returns to Unassigned. No cancel, no reason.
-- Spec: agent-os/specs/2026-12-18-1600-undo-job-sent

-- Same function as 20261215102500, except an offered job may also go back to new inside
-- jobs.take_back (the same jobs.taking_back flag, checked by jobs.guard_taking_back).
create or replace function jobs.check_status_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not jobs.is_legal_move(old.status, new.status)
       and not (new.status = 'new' and old.status in ('offered', 'accepted', 'on_the_way')
                and coalesce(current_setting('jobs.taking_back', true), '') = new.id::text) then
      raise exception 'a job cannot move from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end
$$;

-- Same function as 20261215102500, except the tech is matched with "is not distinct from", so an
-- offered job (no tech) can be pulled back with tech null. Callers that pass the holder are
-- unchanged. Granted to no one.
create or replace function jobs.take_back(job uuid, tech uuid, from_statuses text[]) returns text
language plpgsql set search_path = '' as $$
declare
  was text;
begin
  select j.status into was from jobs.jobs j
   where j.id = take_back.job and j.deleted_at is null
     and j.tech_id is not distinct from take_back.tech
     and j.status = any (take_back.from_statuses)
     for update;
  if was is null then
    return null;
  end if;
  -- No exception handler may wrap this update: an error must end the transaction, or the flag
  -- would stay on after it.
  perform pg_catalog.set_config('jobs.taking_back', take_back.job::text, true);
  update jobs.jobs j set status = 'new', tech_id = null, accepted_at = null
   where j.id = take_back.job;
  perform pg_catalog.set_config('jobs.taking_back', '', true);
  return was;
end
$$;

-- Undo a send. Needs job.assign. Lock order as every dispatch change: job row (dispatch_view) ->
-- job (take_back) -> offers. An offered job goes back to new and its open offers answer taken
-- (the tech sees the offer gone; a later send offers it to them again); no one is told. A job a
-- tech already took goes back as dispatch.take_back_job does to Unassigned (the tech is told).
-- Answers {outcome}: pulled_back {job, tech_notified} | unchanged {job, tech_notified: false}
-- (already new with no tech) | illegal (arrived, done or canceled) | not_found.
create function dispatch.pull_back_job(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jsonb;
  taken jsonb;
  answer jsonb;
begin
  if not platform.can(pull_back_job.business, 'job.assign') then
    raise exception 'only someone who assigns jobs can pull one back'
      using errcode = 'insufficient_privilege';
  end if;
  current := jobs.dispatch_view(pull_back_job.business, pull_back_job.job);
  if current is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  if current ->> 'status' in ('accepted', 'on_the_way') then
    taken := dispatch.take_back_job(pull_back_job.business, pull_back_job.job);
    if taken ->> 'outcome' <> 'taken_back' then
      return jsonb_build_object('outcome', 'illegal');
    end if;
    return jsonb_build_object('outcome', 'pulled_back', 'job', taken -> 'job',
      'tech_notified', taken -> 'tech_notified');
  end if;

  if current ->> 'status' = 'new' and current ->> 'tech_id' is null then
    select jobs.job_answer(j) into answer from jobs.jobs j where j.id = pull_back_job.job;
    return jsonb_build_object('outcome', 'unchanged', 'job', answer, 'tech_notified', false);
  end if;
  if current ->> 'status' <> 'offered' then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  -- Null: the job moved since dispatch_view read it.
  if jobs.take_back(pull_back_job.job, null, array['offered']) is null then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  update dispatch.job_offers o set answer = 'taken', answered_at = now()
   where o.business_id = pull_back_job.business and o.job_id = pull_back_job.job
     and o.answer is null;
  select jobs.job_answer(j) into answer from jobs.jobs j where j.id = pull_back_job.job;
  return jsonb_build_object('outcome', 'pulled_back', 'job', answer, 'tech_notified', false);
end
$$;

revoke execute on function dispatch.pull_back_job(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function dispatch.pull_back_job(uuid, uuid) to jovi_api;
