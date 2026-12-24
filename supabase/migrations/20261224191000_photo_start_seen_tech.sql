-- B577: starting a photo says whose job it is now, so the API can refuse one made for a tech who no
-- longer has the job. Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id

-- The job's tech now; null when nobody has it or there is no such job. Checks no right: only
-- files.start_upload calls it, after files.may_change. Granted to no one.
create function jobs.file_tech(business uuid, job uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select j.tech_id
    from jobs.jobs j
   where j.id = file_tech.job and j.business_id = file_tech.business and j.deleted_at is null
$$;
revoke execute on function jobs.file_tech(uuid, uuid)
  from public, anon, authenticated, service_role;

-- Same signature, so its grant stays and the API that runs now ignores the new key.
-- Saves a pending file, or answers the same pending one again (a fresh link, never capped).
-- Answers {outcome}: started (with bucket, path and the
-- job's tech_id of now, null when nobody has it) | taken | not_found | too_many_pending (with
-- limit job | user).
create or replace function files.start_upload(business uuid, id uuid, job uuid, kind text, mime text,
                                   size integer, sha256 text, max_pending_job integer,
                                   max_pending_user integer, pending_hours integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved files.attachments;
  target_bucket text;
  since timestamptz;
  on_job integer;
  in_business integer;
begin
  if coalesce(max_pending_job, 0) < 1 or coalesce(max_pending_user, 0) < 1
     or coalesce(pending_hours, 0) < 1 then
    raise exception 'files.start_upload needs caps of 1 or more' using errcode = '22023';
  end if;
  if caller is null or not files.may_change(start_upload.business, start_upload.job) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  target_bucket := case start_upload.kind when 'photo' then 'job-media'
                                          when 'receipt' then 'receipts' end;
  if target_bucket is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;

  -- One start at a time per person and business, so two parallel starts can't both pass the cap.
  perform pg_advisory_xact_lock(hashtextextended('files.start_upload:' || start_upload.business
                                                 || ':' || caller, 0));

  -- An id already used: the same pending file again is never capped.
  select a.* into saved from files.attachments a where a.id = start_upload.id;
  if not found then
    since := now() - make_interval(hours => pending_hours);
    select count(*) filter (where a.job_id = start_upload.job), count(*)
      into on_job, in_business
      from files.attachments a
     where a.uploaded_by = caller and a.business_id = start_upload.business
       and a.state = 'pending' and a.deleted_at is null and a.created_at > since;
    if on_job >= max_pending_job then
      return jsonb_build_object('outcome', 'too_many_pending', 'limit', 'job');
    end if;
    if in_business >= max_pending_user then
      return jsonb_build_object('outcome', 'too_many_pending', 'limit', 'user');
    end if;

    insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path,
                                   mime_type, size_bytes, sha256, uploaded_by)
    values (start_upload.id, start_upload.business, start_upload.job, start_upload.kind,
            target_bucket,
            start_upload.business || '/' || start_upload.job || '/' || start_upload.id,
            start_upload.mime, start_upload.size, start_upload.sha256, caller)
    on conflict do nothing;
    select a.* into saved from files.attachments a where a.id = start_upload.id;
  end if;

  if not found or saved.business_id <> start_upload.business or saved.job_id <> start_upload.job
     or saved.kind <> start_upload.kind or saved.uploaded_by <> caller
     or saved.state <> 'pending' or saved.deleted_at is not null then
    return jsonb_build_object('outcome', 'taken');
  end if;
  return jsonb_build_object('outcome', 'started', 'bucket', saved.bucket,
                            'path', saved.storage_path,
                            'tech_id', jobs.file_tech(saved.business_id, saved.job_id));
end
$$;
