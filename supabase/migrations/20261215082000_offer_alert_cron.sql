-- Offer alert and job reminder sweeps in pg_cron (B93, ADR 0018): they ran on an API timer that
-- Cloud Run throttles between requests. Pushes go through the event outbox (B76).
-- Spec: agent-os/specs/2026-12-15-0724-offer-alert-cron

-- pg_cron is loaded by 20261215020300 (or stubbed on plain Postgres).

-- Writes one NotificationSaved outbox row for each new notification a sweep answered that should
-- push now. Rows held by quiet hours (push false) get none: the center row is the truth (B75).
-- Inserts directly: platform.add_event checks the caller's membership, and the cron job has none.
-- Answers how many notifications the sweep wrote. Granted to no one.
create function messaging.queue_pushes(answer jsonb)
returns integer
language sql set search_path = '' as $$
  with made as (
    select n from jsonb_array_elements(queue_pushes.answer -> 'notifications') n
  ), queued as (
    insert into platform.outbox (business_id, name, payload, occurred_at)
    select (n ->> 'business_id')::uuid, 'NotificationSaved',
           jsonb_build_object('notificationId', n ->> 'id', 'userId', n ->> 'user_id',
                              'jobId', n ->> 'job_id', 'category', n ->> 'category'),
           (n ->> 'created_at')::timestamptz
      from made
     where (n ->> 'push')::boolean
  )
  -- A data-changing WITH runs to the end even when the answer doesn't read it.
  select count(*)::integer from made
$$;

-- 5 minutes is ADR 0018's set time (OFFER_ALERT_MINUTES in @jovi/shared); 200 is B22's limit.
-- Not security definer: the cron job runs it as the owner. Safe to repeat: B22's unique index
-- stops a second notification, so no second outbox row.
create function messaging.sweep_offer_alerts()
returns integer
language sql set search_path = '' as $$
  select messaging.queue_pushes(messaging.alert_unanswered_offers(5, 200))
$$;

-- 30 minutes is JOB_REMINDER_MINUTES (B23). Same rules as above.
create function messaging.sweep_job_reminders()
returns integer
language sql set search_path = '' as $$
  select messaging.queue_pushes(messaging.remind_scheduled_jobs(30, 200))
$$;

-- Only the owner (the cron job) runs them.
revoke execute on function messaging.queue_pushes(jsonb)
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function messaging.sweep_offer_alerts()
  from public, anon, authenticated, service_role, jovi_api;
revoke execute on function messaging.sweep_job_reminders()
  from public, anon, authenticated, service_role, jovi_api;

-- Every minute. cron.schedule replaces a job of the same name, so one job each stays.
select cron.schedule(
  'alert-unanswered-offers',
  '* * * * *',
  'select messaging.sweep_offer_alerts()'
);
select cron.schedule(
  'remind-scheduled-jobs',
  '* * * * *',
  'select messaging.sweep_job_reminders()'
);
