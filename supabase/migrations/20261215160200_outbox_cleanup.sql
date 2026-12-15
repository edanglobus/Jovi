-- Nightly outbox and queue cleanup in pg_cron (B188, ADR 0018). Delivered outbox rows and done
-- queue rows are deleted after 7 days; failed and parked rows stay and are counted.
-- Spec: agent-os/specs/2026-12-15-1150-outbox-cleanup

-- pg_cron is loaded by 20261215020300 (or stubbed on plain Postgres).

-- So the nightly delete reads only old finished rows, not the whole table.
create index outbox_delivered on platform.outbox (delivered_at) where state = 'delivered';
create index queue_done on platform.queue (done_at) where state = 'done';

-- Not security definer: the cron job runs it as the owner. Safe to repeat. No audit rows: outbox
-- and queue are signal-like tables. The warning holds counts only (logging standard).
create function platform.clean_outbox_and_queue()
returns jsonb
language plpgsql set search_path = '' as $$
declare
  deleted_events integer;
  deleted_queue_items integer;
  failed_events integer;
  parked_queue_items integer;
begin
  delete from platform.outbox
   where state = 'delivered' and delivered_at < now() - interval '7 days';
  get diagnostics deleted_events = row_count;

  delete from platform.queue
   where state = 'done' and done_at < now() - interval '7 days';
  get diagnostics deleted_queue_items = row_count;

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
    'parked_queue_items', parked_queue_items
  );
end
$$;

-- Only the owner (the cron job) runs it.
revoke execute on function platform.clean_outbox_and_queue()
  from public, anon, authenticated, service_role, jovi_api;

-- Daily at 03:41 UTC (US night, away from the minute-17 key cleanup). cron.schedule replaces a
-- job of the same name, so one job stays.
select cron.schedule(
  'clean-outbox-and-queue',
  '41 3 * * *',
  'select platform.clean_outbox_and_queue()'
);
