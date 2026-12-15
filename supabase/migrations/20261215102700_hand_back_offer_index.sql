-- B115 hand-back: an offer sent again (after a hand-back) pushes again, so "one offer
-- notification per tech per job" becomes "one per sending" (messaging.notify_offers in
-- 20261215102500 checks the offer's sent_at). Destructive: drops the unique index
-- notifications_one_offer; the plain index keeps that lookup fast.
-- Spec: agent-os/specs/2026-12-15-1025-hand-back
create index if not exists notifications_job_user
  on messaging.notifications (job_id, user_id, category);
drop index if exists messaging.notifications_one_offer;
