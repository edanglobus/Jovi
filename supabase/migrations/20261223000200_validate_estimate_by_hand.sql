-- Validates the constraints 20261223000000_estimate_by_hand added not valid (B385), in its own
-- file so the scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-22-2100-estimate-by-hand
alter table jobs.estimates validate constraint estimates_decided_by_user;
alter table jobs.estimates validate constraint estimates_sent_fields;
alter table jobs.estimates validate constraint estimates_decided_how;
alter table jobs.estimates validate constraint estimates_decided_by_hand;
