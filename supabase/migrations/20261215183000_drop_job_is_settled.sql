-- Drops ledger.job_is_settled (B162). Nothing calls it since 20261215045000_settled_fix (a settled
-- job is fixed with a correction move), and only the owner could run it (grants revoked in
-- 20261214070000), so any deploy order is safe.
-- Spec: agent-os/specs/2026-12-15-1735-drop-job-settled
drop function if exists ledger.job_is_settled(uuid);
