-- The index of the foreign key 20261223201000_undo_invoice_paid added (B421), in its own file
-- (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
create index if not exists invoices_paid_undone_by on documents.invoices (paid_undone_by);
