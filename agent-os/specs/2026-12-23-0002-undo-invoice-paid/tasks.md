# Tasks: undo "paid" on an invoice (B421, light F16)

Status: approved
Spec approved by: Edan (2026-12-22, issue #667)

Edan approved that the owner can undo it and a tech can't. The smaller choices are in `shape.md`,
"Decisions" and "An invoice that went out paid".

- [x] 1. Save spec documentation; contract `undoInvoicePaid` exported from `@jovi/shared`, not yet in
      `invoiceRoutes`; `resendInvoice` lists 409 sent_as_paid
- [x] 2. Red (`test-writer`): add it to `invoiceRoutes`, `pnpm contract`, stage `openapi.yaml`; pgTAP
      `supabase/tests/undo_invoice_paid.sql`; the function in the list of `business_isolation.sql`;
      route tests in `invoices.routes.db.test.ts`, PDF and email tests in `invoice-files.db.test.ts`
- [x] 3. Green: migrations `20261223115000` (columns, functions), `20261223115010`
      (index), `20261223115020` (validate)
- [x] 4. Green: `documents` module: refusals `invoice_not_paid` and `sent_as_paid`, repo `undoPaid`,
      route
- [x] 5. Docs: `permission-matrix.md` (Invoices row), `architecture.md`, `glossary.md` ("Undo paid"),
      `supabase/AGENTS.md` if it lists the function
- [x] 6. `pnpm verify` and `pnpm test:db` green, reviews, retro, PR ready
- [x] 7. Review fixes: constraints `not valid` then validated, index in its own migration, a repeated
      undo checks the undo's right (`documents.undone_invoice`), gitleaks allows spec folder names
