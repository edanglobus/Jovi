-- Validates the constraints 20261223201000_undo_invoice_paid added not valid (B421), in its own
-- file so the scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
alter table documents.invoices validate constraint invoices_paid_undone_by_user;
alter table documents.invoices validate constraint invoices_sent_paid_with;
alter table documents.invoices validate constraint invoices_paid_undone;
