-- The index of the foreign key 20261223000000_estimate_by_hand added (B385), in its own file
-- (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-22-2100-estimate-by-hand
create index if not exists estimates_decided_by on jobs.estimates (decided_by);
