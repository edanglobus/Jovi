-- The nightly cleanup also counts 'dropped' queue rows (B225) in its answer and warning, like
-- parked rows, so a burst of dropped work shows in the Postgres log (B248).
-- Spec: agent-os/specs/2026-12-18-2230-queue-dropped-warning

-- Same name, job and owner-only grants as B188 (20261215160200); keeps the B225 7-day delete of
-- 'dropped' rows and the B221 30-day deletes (20261218170100). Not security definer: the cron
-- job runs it as the owner. The counts are taken after the deletes, so they are the rows that
-- stay (dropped: the last 7 days, read through the queue_dropped index).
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
  dropped_queue_items integer;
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
  select count(*) into dropped_queue_items from platform.queue where state = 'dropped';

  -- pg_cron keeps only the command tag, so the Postgres log is where stuck rows show again.
  -- Counts only: no id, business, kind, payload or error.
  if failed_events + parked_queue_items + dropped_queue_items > 0 then
    raise warning 'outbox cleanup: % failed events, % parked queue items, % dropped queue items',
      failed_events, parked_queue_items, dropped_queue_items;
  end if;

  return jsonb_build_object(
    'deleted_events', deleted_events,
    'failed_events', failed_events,
    'deleted_queue_items', deleted_queue_items,
    'parked_queue_items', parked_queue_items,
    'deleted_failed_events', deleted_failed_events,
    'deleted_parked_queue_items', deleted_parked_queue_items,
    'dropped_queue_items', dropped_queue_items
  );
end
$$;

-- Only the owner (the cron job, ops in the SQL editor) runs it.
revoke execute on function platform.clean_outbox_and_queue()
  from public, anon, authenticated, service_role, jovi_api;
