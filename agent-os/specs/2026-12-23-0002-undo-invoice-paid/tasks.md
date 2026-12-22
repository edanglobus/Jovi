# Tasks: undo "paid" on an invoice (B421, light F16)

Status: approved
Spec approved by: Edan (2026-12-22, issue #667)

Edan approved that the owner can undo it and a tech can't. The smaller choices are in `shape.md`,
"Decisions" and "An invoice that went out paid".

- [x] 1. Save spec documentation; contract `undoInvoicePaid` exported from `@jovi/shared`, not yet in
      `invoiceRoutes`; `resendInvoice` lists 409 sent_as_paid
- [ ] 2. Red (`test-writer`): add it to `invoiceRoutes`, `pnpm contract`, stage `openapi.yaml`; pgTAP
      `supabase/tests/undo_invoice_paid.sql`; the function in the list of `business_isolation.sql`;
      route tests in `invoices.routes.db.test.ts`, PDF and email tests in `invoice-files.db.test.ts`
- [ ] 3. Green: migration `20261223100000_undo_invoice_paid.sql`
- [ ] 4. Green: `documents` module: refusals `invoice_not_paid` and `sent_as_paid`, repo `undoPaid`,
      route
- [ ] 5. Docs: `permission-matrix.md` (Invoices row), `architecture.md`, `glossary.md` ("Undo paid"),
      `supabase/AGENTS.md` if it lists the function
- [ ] 6. `pnpm verify` and `pnpm test:db` green, reviews, retro, PR ready
