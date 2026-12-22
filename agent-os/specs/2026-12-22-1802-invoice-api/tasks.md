# Tasks: invoice API (B335, light F16)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

## Slice 1: the invoice (this PR)

- [x] 1. Save spec documentation; contract `packages/shared/src/contract/invoices.ts`, exported from
      `@jovi/shared`; `documents` row in `architecture.md` and commit scope
- [x] 2. Red (`test-writer`): add `invoiceRoutes` to `apiRoutes`, `pnpm contract`, stage
      `apps/api/openapi.yaml`; pgTAP `supabase/tests/invoices.sql`; route and db tests in
      `modules/documents`; isolation lines in `business_isolation.sql`
- [x] 3. Green: migration `<ts>_invoices.sql` (schema, tables, audit, frozen triggers,
      `jobs.invoice_job`, definer functions, erase)
- [x] 4. Green: `modules/documents` (use cases, repo, routes, door), mounted in `app.ts`
- [x] 5. Docs: `supabase/AGENTS.md` definer list, permission matrix
- [x] 6. `pnpm verify` green, reviews, retro, PR ready

## Slice 2: PDF and email (own PR, before B336)

Built in `../2026-12-22-2107-invoice-pdf-email` (B410). Its tasks replace these.

- [x] 7. Edan approves the `invoices` bucket for the Storage writer and remover (ADR 0015, `rls.md`)
- [x] 8. Port `integrations/pdf` with `pdfkit` and a fake; same row, same bytes
- [x] 9. Private bucket `invoices`, Storage RLS, writer and nightly cleanup of erased customers' PDFs
- [x] 10. Email port attachments; customer email kind `invoice`; `InvoiceSent` listener
- [x] 11. No receipt email when the job has a sent invoice (`invoiced`), in the same PR as 10
- [x] 12. Routes: resend and PDF link
