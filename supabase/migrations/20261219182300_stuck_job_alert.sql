-- Stuck job alert on the work queue (B201, F3, F17, v0-acceptance "on the way for more than 60
-- minutes is marked stuck", ADR 0018): moving a job on the way plans one
-- 'messaging.stuck_job_alert' queue item 60 minutes later; if the job is still on the way then,
-- each person who assigns jobs gets one job_stuck notification. Jobs already on the way before
-- this migration get no item.
-- Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue

-- Door of jobs: when a live job of the business went on the way, if it is still on the way and
-- that was 60 minutes ago or more (the B14 stuck rule).
-- Null otherwise: moved on, deleted, of another business or not yet stuck. Granted to no one.
create function jobs.stuck_since(business uuid, job uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select j.status_changed_at from jobs.jobs j
   where j.business_id = stuck_since.business and j.id = stuck_since.job
     and j.deleted_at is null and j.status = 'on_the_way'
     and j.status_changed_at <= now() - interval '60 minutes'
$$;

-- Door of messaging: plans the job's stuck alert 60 minutes after it went on the way. Inserts
-- into platform.queue directly: system work has no requester, and the kind has no
-- platform.queue_kinds row, so no caller can add it (B174). Granted to no one: only the jobs
-- trigger calls it. A job that goes on the way again while its item still waits gets no second
-- item: the waiting one moves to the new time, so a job handed back and sent again still alerts
-- 60 minutes after its last move (one waiting item per job).
create function messaging.plan_stuck_alert(business uuid, job uuid, since timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update platform.queue q set run_at = plan_stuck_alert.since + interval '60 minutes'
   where q.business_id = plan_stuck_alert.business and q.kind = 'messaging.stuck_job_alert'
     and q.state = 'waiting' and q.payload ->> 'jobId' = plan_stuck_alert.job::text;
  if not found then
    insert into platform.queue (business_id, kind, payload, run_at)
    values (plan_stuck_alert.business, 'messaging.stuck_job_alert',
            jsonb_build_object('jobId', plan_stuck_alert.job),
            plan_stuck_alert.since + interval '60 minutes');
  end if;
end
$$;

-- On the on_the_way event, in the move's transaction. The job's status_changed_at is already
-- set (the event comes from the job's after update trigger); the event time is only a fallback,
-- as in jobs.plan_review_request. Granted to no one.
create function jobs.plan_stuck_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform messaging.plan_stuck_alert(
    new.business_id, new.job_id,
    coalesce((select j.status_changed_at from jobs.jobs j
               where j.business_id = new.business_id and j.id = new.job_id),
             new.occurred_at));
  return null;
end
$$;

create trigger plan_stuck_alert after insert on jobs.job_events
  for each row when (new.to_status = 'on_the_way') execute function jobs.plan_stuck_alert();

-- Run by the queue worker with no caller: jovi_api calls it from db.asSystem only (rls.md). A
-- job still on the way for 60 minutes alerts each active member who may assign jobs (by action,
-- not role) with job_stuck on, once per job and person (notifications_one_stuck), and writes a
-- NotificationSaved outbox row for each that pushes now (quiet hours hold the push, B75). Safe to repeat. Answers
-- {outcome: ok, notifications: n} with n new rows, or {outcome: skipped, reason: not_stuck}.
create function messaging.alert_stuck_job(business uuid, job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  holder uuid;
  saved messaging.notifications;
  made jsonb := '[]';
begin
  if jobs.stuck_since(alert_stuck_job.business, alert_stuck_job.job) is null then
    return jsonb_build_object('outcome', 'skipped', 'reason', 'not_stuck');
  end if;
  foreach holder in array identity.permission_holder_ids(alert_stuck_job.business, 'job.assign') loop
    saved := messaging.record(alert_stuck_job.business, holder, 'job_stuck', alert_stuck_job.job);
    if saved.id is not null then
      made := made || jsonb_build_array(messaging.sent_answer(saved));
    end if;
  end loop;
  return jsonb_build_object(
    'outcome', 'ok',
    'notifications', messaging.queue_pushes(jsonb_build_object('notifications', made)));
end
$$;

revoke execute on function jobs.stuck_since(uuid, uuid),
  messaging.plan_stuck_alert(uuid, uuid, timestamptz), jobs.plan_stuck_alert(),
  messaging.alert_stuck_job(uuid, uuid)
  from public, anon, authenticated, service_role, jovi_api;
grant execute on function messaging.alert_stuck_job(uuid, uuid) to jovi_api;
