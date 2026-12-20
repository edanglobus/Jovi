-- B173: the index of the notifications_export foreign key (20261220191010).
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue
create index if not exists notifications_business_export
  on messaging.notifications (business_id, export_id);
