-- Index for B174, in its own migration because files.attachments already exists (migrations
-- standard). The column is in 20261219050000, the functions in 20261219050200.
-- Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup

-- files.stale_files reads deleted rows not yet removed, per business.
create index if not exists attachments_to_remove on files.attachments (business_id, deleted_at)
  where deleted_at is not null and file_removed_at is null;
