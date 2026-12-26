-- Indexes for 20261227180100_cancel_invoice (B591), before it drops the two unique constraints that
-- served these reads: one live row per number and version, a job's invoices, and the next number (which
-- counts deleted rows too).
-- Spec: agent-os/specs/2026-12-26-1400-cancel-invoice
create unique index if not exists invoices_live_version on documents.invoices (business_id, number, version)
  where deleted_at is null;
create index if not exists invoices_business_job on documents.invoices (business_id, job_id);
create index if not exists invoices_business_number on documents.invoices (business_id, number);
