-- Validates the check 20261227050000 added not valid (B692), in its own file so the scan never holds the
-- add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
alter table messaging.receipt_sends validate constraint receipt_sends_one_outcome;
