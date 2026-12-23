-- B553: a job is the caller's before it is locked. These three locked the row and checked after, so a
-- tech who knew an id could hold, or wait on, any job of the business. The own-job rule is now in the
-- `where` of the locking read: Postgres locks only rows that match, and checks the rule again on the
-- new row after a wait. Nothing else changes; a replace keeps the grants.
-- `job.view_all` taken away during the wait is not noticed: accepted, the action check ran before.
-- Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard

-- As 20261214030000, but for the lock.
create or replace function jobs.move_status(
  business uuid, job uuid, to_status text, lat double precision, lng double precision,
  accuracy_m double precision
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(move_status.business, 'job.update_status') then
    raise exception 'only someone who moves jobs can move one'
      using errcode = 'insufficient_privilege';
  end if;
  if move_status.to_status is null or move_status.to_status not in ('on_the_way', 'arrived') then
    raise exception 'a job moves here only to on_the_way or arrived, not %', move_status.to_status
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = move_status.job and j.business_id = move_status.business and j.deleted_at is null
     and (j.tech_id is not distinct from auth.uid()
          or (select platform.can(move_status.business, 'job.view_all')))
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if current.status = move_status.to_status then
    return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer(current));
  end if;
  if not jobs.is_legal_move(current.status, move_status.to_status) then
    return jsonb_build_object('outcome', 'illegal');
  end if;

  perform set_config('jobs.event_point', case when move_status.lat is not null then
    jsonb_build_object('lat', move_status.lat, 'lng', move_status.lng,
                       'accuracy_m', move_status.accuracy_m)::text else '' end, true);
  update jobs.jobs j set status = move_status.to_status where j.id = move_status.job
    returning * into current;
  perform set_config('jobs.event_point', '', true);
  return jsonb_build_object('outcome', 'moved', 'job', jobs.job_answer(current));
end
$$;

-- As 20261223227000, but for the lock.
create or replace function jobs.close_check(business uuid, job uuid, result text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if not platform.can(close_check.business, 'job.close') then
    raise exception 'only someone who closes jobs can close one'
      using errcode = 'insufficient_privilege';
  end if;
  if close_check.result is null or close_check.result not in ('done', 'customer_canceled') then
    raise exception 'a close is done or customer_canceled, not %', close_check.result
      using errcode = 'invalid_parameter_value';
  end if;
  select * into current from jobs.jobs j
   where j.id = close_check.job and j.business_id = close_check.business and j.deleted_at is null
     and (j.tech_id is not distinct from auth.uid()
          or (select platform.can(close_check.business, 'job.view_all')))
     for update;
  if not found then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if (close_check.result = 'done'
      and not jobs.can_close_done(current.status,
                                  platform.can(close_check.business, 'job.view_all')))
     or (close_check.result = 'customer_canceled'
         and current.status not in ('accepted', 'on_the_way', 'arrived')) then
    return jsonb_build_object('outcome', 'illegal');
  end if;
  return jsonb_build_object('outcome', 'ok', 'tech_id', current.tech_id);
end
$$;

-- As 20261222140000, but for the lock. The read with no lock takes the same rule.
create or replace function jobs.estimate_job(business uuid, job uuid, lock boolean) returns jobs.jobs
language plpgsql security definer set search_path = '' as $$
declare
  current jobs.jobs;
begin
  if auth.uid() is null or not (estimate_job.business = any (platform.my_business_ids())) then
    return null;
  end if;
  if not platform.can(estimate_job.business, 'job.close') then
    raise exception 'only someone who prices jobs can work on estimates'
      using errcode = 'insufficient_privilege';
  end if;
  if estimate_job.lock then
    select * into current from jobs.jobs j
     where j.id = estimate_job.job and j.business_id = estimate_job.business and j.deleted_at is null
       and (j.tech_id is not distinct from auth.uid()
            or (select platform.can(estimate_job.business, 'job.view_all')))
       for update;
  else
    select * into current from jobs.jobs j
     where j.id = estimate_job.job and j.business_id = estimate_job.business and j.deleted_at is null
       and (j.tech_id is not distinct from auth.uid()
            or (select platform.can(estimate_job.business, 'job.view_all')));
  end if;
  if not found then
    return null;
  end if;
  return current;
end
$$;
