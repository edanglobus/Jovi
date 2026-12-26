-- The index of the foreign key 20261227180100_cancel_invoice added (B591), in its own file
-- (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-26-1400-cancel-invoice
create index if not exists invoices_canceled_by on documents.invoices (canceled_by);
