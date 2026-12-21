-- B318: the nightly storage cleanup also removes logo files no one can reach any more. A
-- replaced or removed logo answers 404 at once and its last read link lasts 300 s; a pending
-- upload link lasts 2 hours. So 1 day (the job-media grace) is a safe age for both.
-- Spec: agent-os/specs/2026-12-21-2227-logo-reader

-- Null until the cleanup deleted the file. Not sensitive.
alter table files.business_logos add column file_removed_at timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('files.business_logos', 'file_removed_at', false);

-- The return type gains logo_id, so the function is dropped and made again. The B174 branches
-- are unchanged (logo_id null). New: ended logos past 1 day and pending ones started past 1 day,
-- not yet removed, at <business_id>/<id>. Granted to jovi_api only.
drop function files.stale_files(uuid, integer);
create function files.stale_files(business uuid, max integer)
returns table (bucket text, path text, attachment_id uuid, logo_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.bucket, s.path, s.attachment_id, s.logo_id
    from (
      select o.bucket_id as bucket, o.name as path, null::uuid as attachment_id,
             null::uuid as logo_id, o.created_at
        from storage.objects o
       where o.bucket_id = 'exports'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '7 days'
      union all
      select o.bucket_id, o.name, null::uuid, null::uuid, o.created_at
        from storage.objects o
       where o.bucket_id = 'imports'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '30 days'
      union all
      select a.bucket, a.storage_path, a.id, null::uuid, a.created_at
        from files.attachments a
       where a.business_id = stale_files.business
         and a.bucket in ('job-media', 'receipts')
         and a.deleted_at is not null
         and a.deleted_at < now() - interval '30 days'
         and a.file_removed_at is null
      union all
      select o.bucket_id, o.name, null::uuid, null::uuid, o.created_at
        from storage.objects o
       where o.bucket_id = 'job-media'
         and o.name like stale_files.business::text || '/%'
         and o.created_at < now() - interval '1 day'
         and not exists (
           select 1 from files.attachments a
            where a.business_id = stale_files.business
              and a.bucket = o.bucket_id and a.storage_path = o.name)
      union all
      select 'logos', l.business_id::text || '/' || l.id::text, null::uuid, l.id, l.created_at
        from files.business_logos l
       where l.business_id = stale_files.business
         and l.file_removed_at is null
         and ((l.status in ('replaced', 'removed') and l.ended_at < now() - interval '1 day')
              or (l.status = 'pending' and l.created_at < now() - interval '1 day'))
    ) s
   order by s.created_at, s.path
   limit greatest(stale_files.max, 0)
$$;

revoke execute on function files.stale_files(uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function files.stale_files(uuid, integer) to jovi_api;

-- Marks logo rows of the business whose file the cleanup removed: only rows the stale rule
-- above still answers (never a ready or fresh one, nor another business's). An abandoned
-- pending row also ends as removed, so a late finish answers not_found. Answers the count.
-- The audit trigger on this table covers only insert and delete, so each changed row is
-- recorded here, like remove_logo: status and time only, never the file name or path. No actor
-- (the nightly job runs as the system).
create function files.mark_logos_removed(business uuid, ids uuid[])
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  marked integer := 0;
  changed record;
begin
  for changed in
    with old as (
      select l.id, l.status
        from files.business_logos l
       where l.business_id = mark_logos_removed.business
         and l.id = any (mark_logos_removed.ids)
         and l.file_removed_at is null
         and ((l.status in ('replaced', 'removed') and l.ended_at < now() - interval '1 day')
              or (l.status = 'pending' and l.created_at < now() - interval '1 day'))
         for update of l
    )
    update files.business_logos l
       set file_removed_at = now(),
           status = case when l.status = 'pending' then 'removed' else l.status end,
           ended_at = coalesce(l.ended_at, now())
      from old
     where l.id = old.id
    returning l.id, old.status as status_before, l.status as status_after, l.file_removed_at
  loop
    perform audit.record(mark_logos_removed.business, null, 'files.logo.file_removed',
                         'files.business_logos', changed.id,
                         jsonb_build_object('status', changed.status_before),
                         jsonb_build_object('status', changed.status_after,
                                            'file_removed_at', changed.file_removed_at),
                         null);
    marked := marked + 1;
  end loop;
  return marked;
end
$$;

revoke execute on function files.mark_logos_removed(uuid, uuid[])
  from public, anon, authenticated, service_role;
grant execute on function files.mark_logos_removed(uuid, uuid[]) to jovi_api;
