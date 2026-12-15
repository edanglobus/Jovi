-- Upload limits (B202): files.start_upload counts the caller's pending files of the last hours.
-- The count filters uploaded_by, business_id, then a created_at range; job_id rides along so
-- the per job count needs no table read.
create index if not exists files_attachments_pending_by_uploader
  on files.attachments (uploaded_by, business_id, created_at) include (job_id)
  where state = 'pending' and deleted_at is null;
