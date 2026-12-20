-- B174: storage cleanup each night. pg_cron adds one files.clean_storage queue item per live
-- business; the API's handler asks files.stale_files, removes the files through the Storage API
-- (never by deleting storage.objects rows) and marks the removed rows.
-- Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup

-- Up to `max` stale files of one business, oldest first: exports past 7 days, imports past 30,
-- job-media and receipts rows deleted past 30 days (undo window) and not yet removed, and
-- job-media objects with no row past a 1 day grace. A kept receipt's photo is never answered
-- (Edan on #406). No caller: the queue handler runs it as the system; granted to jovi_api only.
create function files.stale_files(business uuid, max integer)
returns table (bucket text, path text, attachment_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.bucket, s.path, s.attachment_id
    from (
      select o.bucket_id as bucket, o.name as path, null::uuid as attachment_id, o.created_at
        from storage.objects o
       where o.bucket_id = 'exports'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '7 days'
      union all
      select o.bucket_id, o.name, null::uuid, o.created_at
        from storage.objects o
       where o.bucket_id = 'imports'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '30 days'
      union all
      select a.bucket, a.storage_path, a.id, a.created_at
        from files.attachments a
       where a.business_id = stale_files.business
         and a.bucket in ('job-media', 'receipts')
         and a.deleted_at is not null
         and a.deleted_at < now() - interval '30 days'
         and a.file_removed_at is null
      union all
      select o.bucket_id, o.name, null::uuid, o.created_at
        from storage.objects o
       where o.bucket_id = 'job-media'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '1 day'
         and not exists (
           select 1 from files.attachments a
            where a.business_id = stale_files.business
              and a.bucket = o.bucket_id and a.storage_path = o.name)
    ) s
   order by s.created_at, s.path
   limit greatest(stale_files.max, 0)
$$;

revoke execute on function files.stale_files(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function files.stale_files(uuid, integer) to jovi_api;

-- Marks rows of the business whose file the cleanup removed: only rows deleted past the window
-- and not yet marked (an id of another business, or a fresh one, changes nothing). Answers the
-- count. The audit trigger writes a row per mark.
create function files.mark_files_removed(business uuid, ids uuid[])
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  marked integer;
begin
  update files.attachments a
     set file_removed_at = now()
   where a.business_id = mark_files_removed.business
     and a.id = any (mark_files_removed.ids)
     and a.deleted_at is not null
     and a.deleted_at < now() - interval '30 days'
     and a.file_removed_at is null;
  get diagnostics marked = row_count;
  return marked;
end
$$;

revoke execute on function files.mark_files_removed(uuid, uuid[])
  from public, anon, authenticated, service_role;
grant execute on function files.mark_files_removed(uuid, uuid[]) to jovi_api;

-- One waiting files.clean_storage item per live business that has none yet (system work: no
-- requester, payload {}). The kind has no platform.queue_kinds row, so no caller can add it.
-- Answers the number of rows added. Only the owner (the cron job) runs it.
create function files.enqueue_storage_cleanup()
returns integer
language sql set search_path = '' as $$
  with added as (
    insert into platform.queue (business_id, kind, payload)
    select b.id, 'files.clean_storage', '{}'::jsonb
      from identity.businesses b
     where b.deleted_at is null
       and not exists (
         select 1 from platform.queue q
          where q.business_id = b.id and q.kind = 'files.clean_storage' and q.state = 'waiting')
    returning 1
  )
  select count(*)::integer from added
$$;

revoke execute on function files.enqueue_storage_cleanup()
  from public, anon, authenticated, service_role, jovi_api;

-- Daily at 05:29 UTC (US night; away from minute 17, */10, 03:41 and 04:53). cron.schedule
-- replaces a job of the same name, so one job stays.
select cron.schedule(
  'clean-storage',
  '29 5 * * *',
  'select files.enqueue_storage_cleanup()'
);
