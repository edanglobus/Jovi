-- B173: validates the constraints added not valid in 20261220204010, in a file of its own.
-- Spec: agent-os/specs/2026-12-20-1910-large-export-queue
alter table messaging.notifications validate constraint notifications_export;
alter table messaging.notifications validate constraint notifications_export_only_ready;
