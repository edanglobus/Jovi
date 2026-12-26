-- Validates the constraints 20261227180100_cancel_invoice added not valid (B591), in its own file so the
-- scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-26-1400-cancel-invoice
alter table documents.invoices validate constraint invoices_status;
alter table documents.invoices validate constraint invoices_canceled;
alter table documents.invoices validate constraint invoices_canceled_by_user;
