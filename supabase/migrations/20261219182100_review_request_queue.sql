-- Review request on the work queue (B201, product spec 8, ADR 0018): the close plans one
-- 'messaging.review_request' queue item that runs 2 hours after the close. The B127 pg_cron
-- sweep and its ReviewRequestDue outbox rows go.
-- Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue

-- Same signature as 20261219101000. queued_at now means planned on the queue. The queue row is
-- written only when the review_requests row is new, so a second call writes nothing. Inserts
-- into platform.queue directly: system work has no requester, and the kind has no
-- platform.queue_kinds row, so no caller can add it (B174). 2 hours: product spec F6. Granted
-- to no one: only the jobs trigger calls it.
create or replace function messaging.plan_review_request(business uuid, job uuid, closed timestamptz)
returns void
language sql security definer set search_path = '' as $$
  with planned as (
    insert into messaging.review_requests (business_id, job_id, closed_at, queued_at)
    values (plan_review_request.business, plan_review_request.job, plan_review_request.closed, now())
    on conflict (business_id, job_id) do nothing
    returning business_id, job_id, closed_at
  )
  insert into platform.queue (business_id, kind, payload, run_at)
  select p.business_id, 'messaging.review_request', jsonb_build_object('jobId', p.job_id),
         p.closed_at + interval '2 hours'
    from planned p
$$;

-- Moves the work the sweep left onto the queue. Rows never queued and closed in the last 24
-- hours get an item at close plus 2 hours, or now when that is past; older ones were never
-- sendable and stay as they are. Waiting ReviewRequestDue outbox rows whose jobId is a UUID
-- become items due now. Waiting and failed ReviewRequestDue rows then leave the outbox, as no
-- listener reads them any more: a failed one (the B127 listener gave up after its retries) and
-- one with a bad jobId are not sent again. Delivered ones stay as history. Run once below, then
-- dropped.
create function messaging.backfill_review_request_queue() returns void
language plpgsql set search_path = '' as $$
begin
  with planned as (
    update messaging.review_requests r set queued_at = now()
     where r.queued_at is null and r.closed_at >= now() - interval '24 hours'
    returning r.business_id, r.job_id, r.closed_at
  )
  insert into platform.queue (business_id, kind, payload, run_at)
  select p.business_id, 'messaging.review_request', jsonb_build_object('jobId', p.job_id),
         greatest(p.closed_at + interval '2 hours', now())
    from planned p;

  with due as (
    delete from platform.outbox o
     where o.name = 'ReviewRequestDue' and o.state in ('waiting', 'failed')
    returning o.business_id, o.payload, o.state
  )
  insert into platform.queue (business_id, kind, payload, run_at)
  select d.business_id, 'messaging.review_request',
         jsonb_build_object('jobId', d.payload ->> 'jobId'), now()
    from due d
   where d.state = 'waiting'
     and d.payload ->> 'jobId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
end
$$;

revoke execute on function messaging.plan_review_request(uuid, uuid, timestamptz),
  messaging.backfill_review_request_queue()
  from public, anon, authenticated, service_role, jovi_api;

-- The cron job goes first, so no sweep writes a new outbox row after the backfill.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'queue-review-requests') then
    perform cron.unschedule('queue-review-requests');
  end if;
end
$$;
drop function messaging.sweep_review_requests();

select messaging.backfill_review_request_queue();
drop function messaging.backfill_review_request_queue();
