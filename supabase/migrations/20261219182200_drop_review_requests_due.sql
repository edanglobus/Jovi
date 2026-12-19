-- B201: the review request sweep is gone (20261219182100), so nothing reads rows by this index
-- any more. Rows are queued when they are planned. DROP noted in the PR.
-- Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
drop index if exists messaging.review_requests_due;
