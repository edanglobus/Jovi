-- Close photo of a job (B314): its newest ready photo, with the taker's name. Read only: no new
-- table, column or index (files.attachments is read by business and job like job_attachments).
-- Spec: agent-os/specs/2026-12-21-0631-close-photo-view

-- Answers {outcome}: not_found (the caller may not read the job's files) | none | found with
-- id, bucket, path, created_at and taker_name (null when the taker is not a member now).
create function files.close_photo(business uuid, job uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  found_photo jsonb;
begin
  if jobs.file_access(close_photo.business, close_photo.job) is null then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  select jsonb_build_object('outcome', 'found', 'id', a.id, 'bucket', a.bucket,
                            'path', a.storage_path, 'created_at', a.created_at,
                            'taker_name', identity.member_name(a.business_id, a.uploaded_by))
    into found_photo
    from files.attachments a
   where a.business_id = close_photo.business and a.job_id = close_photo.job
     and a.kind = 'photo' and a.state = 'ready' and a.deleted_at is null
   order by a.created_at desc, a.id desc
   limit 1;
  return coalesce(found_photo, jsonb_build_object('outcome', 'none'));
end
$$;

revoke execute on function files.close_photo(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function files.close_photo(uuid, uuid) to jovi_api;
