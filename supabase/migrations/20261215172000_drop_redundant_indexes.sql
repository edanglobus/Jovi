-- B206: drop two indexes B176 made redundant (the contract step of B176's expand).
-- Spec: agent-os/specs/2026-12-15-1607-drop-redundant-indexes
-- fix_requests_business (business_id) is a leading prefix of fix_requests_business_job.
-- fix_requests_answered_entry (partial) holds a subset of fix_requests_answered_entry_all's rows.
-- Not concurrently: the file runs in one transaction; the table is pilot size.
-- Undo: recreate them as in 20261215103400_fix_requests.sql.
drop index if exists ledger.fix_requests_business;
drop index if exists ledger.fix_requests_answered_entry;
