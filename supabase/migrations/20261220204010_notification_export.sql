-- B173: an export_ready center row names the export a tap opens. Additive and nullable; the
-- foreign key and check are added not valid and validated in 20261220204030
-- (standards/database/migrations.md). Its index is 20261220204020.
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue

alter table messaging.notifications add column export_id uuid;
insert into audit.columns (table_name, column_name, personal) values
  ('messaging.notifications', 'export_id', false);

alter table messaging.notifications add constraint notifications_export
  foreign key (business_id, export_id) references analytics.exports (business_id, id)
  on delete restrict not valid;
alter table messaging.notifications add constraint notifications_export_only_ready
  check ((category = 'export_ready') = (export_id is not null)) not valid;
