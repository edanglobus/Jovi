-- Failed outbox rows and parked queue items: deleted 30 days after their last try, and ops can
-- re-run one (B221). "Last try" is next_try_at (outbox) and run_at (queue); a re-run sets it to
-- now, so a row that fails again gets a new 30 days.
-- Spec: agent-os/specs/2026-12-15-2330-failed-outbox-retention

-- Same name, answer keys and job as B188 (20261215160200), keeps B225's 7-day delete of
-- 'dropped' queue rows (20261215232000); adds the 30-day deletes. Not security
-- definer: the cron job runs it as the owner. The counts are taken after the deletes, so they
-- are the rows that stay.
create or replace function platform.clean_outbox_and_queue()
returns jsonb
language plpgsql set search_path = '' as $$
declare
  deleted_events integer;
  deleted_queue_items integer;
  deleted_failed_events integer;
  deleted_parked_queue_items integer;
  failed_events integer;
  parked_queue_items integer;
begin
  delete from platform.outbox
   where state = 'delivered' and delivered_at < now() - interval '7 days';
  get diagnostics deleted_events = row_count;

  delete from platform.queue
   where state in ('done', 'dropped') and done_at < now() - interval '7 days';
  get diagnostics deleted_queue_items = row_count;

  delete from platform.outbox
   where state = 'failed' and next_try_at < now() - interval '30 days';
  get diagnostics deleted_failed_events = row_count;

  delete from platform.queue
   where state = 'parked' and run_at < now() - interval '30 days';
  get diagnostics deleted_parked_queue_items = row_count;

  select count(*) into failed_events from platform.outbox where state = 'failed';
  select count(*) into parked_queue_items from platform.queue where state = 'parked';

  -- pg_cron keeps only the command tag, so the Postgres log is where stuck rows show again.
  if failed_events + parked_queue_items > 0 then
    raise warning 'outbox cleanup: % failed events, % parked queue items',
      failed_events, parked_queue_items;
  end if;

  return jsonb_build_object(
    'deleted_events', deleted_events,
    'failed_events', failed_events,
    'deleted_queue_items', deleted_queue_items,
    'parked_queue_items', parked_queue_items,
    'deleted_failed_events', deleted_failed_events,
    'deleted_parked_queue_items', deleted_parked_queue_items
  );
end
$$;

-- Ops re-runs one failed event: waiting again with 0 attempts, due now. last_error stays for ops
-- (event_delivered clears it). False when the id is unknown or the row is not failed.
create function platform.rerun_event(id uuid)
returns boolean
language sql set search_path = '' as $$
  with done as (
    update platform.outbox o
       set state = 'waiting', attempts = 0, next_try_at = now()
     where o.id = rerun_event.id and o.state = 'failed'
    returning 1
  )
  select exists (select 1 from done);
$$;

-- Ops re-runs one parked queue item: tries back to 0 so claim_queue does not park it again at
-- once, due now. last_error stays. False when the id is unknown or the row is not parked.
create function platform.rerun_queue_item(id uuid)
returns boolean
language sql set search_path = '' as $$
  with done as (
    update platform.queue q
       set state = 'waiting', tries = 0, run_at = now()
     where q.id = rerun_queue_item.id and q.state = 'parked'
    returning 1
  )
  select exists (select 1 from done);
$$;

-- Only the owner (the cron job, ops in the SQL editor) runs them.
revoke execute on function platform.clean_outbox_and_queue(), platform.rerun_event(uuid),
  platform.rerun_queue_item(uuid)
  from public, anon, authenticated, service_role, jovi_api;
