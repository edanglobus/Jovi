-- B174: the nightly storage cleanup marks a deleted attachment whose file it removed, so the row
-- is never answered again. Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup

-- Null until the cleanup removed the file from Storage. Not personal.
alter table files.attachments add column file_removed_at timestamptz;
insert into audit.columns (table_name, column_name, personal) values
  ('files.attachments', 'file_removed_at', false);
