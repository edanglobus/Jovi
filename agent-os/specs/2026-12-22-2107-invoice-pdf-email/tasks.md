# Tasks: invoice PDF, email, resend, download (B410, light F16)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

The `invoices` bucket for the Storage writer and remover: approved by Edan on 2026-12-22, recorded on
issue #667 (ADR 0015). Tasks 7 to 12 of `../2026-12-22-1802-invoice-api/tasks.md` are done here.

- [x] 1. Save spec documentation; ADR 0015 and `rls.md`; contract `resendInvoice` and `getInvoicePdf`
      exported from `@jovi/shared`, not yet in `invoiceRoutes`
- [x] 2. Red (`test-writer`): add both to `invoiceRoutes`, `pnpm contract`, stage `openapi.yaml`;
      `storageBuckets.invoices`; pgTAP `supabase/tests/invoice_pdf.sql`, receipt, cleanup and
      isolation lines; tests of the PDF and email ports, writer, handler, cleanup and routes
- [x] 3. Green: migration `20261223070000_invoice_pdf.sql`
- [x] 4. Green: port `integrations/pdf` (pdfkit, fonts with licence, fake); `tsup` copies the fonts and
      `data.trie`; `server.ts` makes the writer at start
- [x] 5. Green: email attachments; `invoices` in the Storage writer; `messaging.sendInvoiceEmail`;
      receipt reason `invoiced`
- [x] 6. Green: `documents` queue handler and `documentsQueueHandlers`, wired in `app.ts` (the writer
      goes only to the handler); cleanup of `invoices` in `files`
- [x] 7. Green: routes resend and PDF link with limits
- [x] 8. Docs: contract texts that say "Nothing is emailed yet", `architecture.md`,
      `supabase/AGENTS.md`, `infra/README.md` (backup table), permission matrix
- [ ] 9. `pnpm verify` green, Docker smoke test in CI green, reviews, retro, PR ready
