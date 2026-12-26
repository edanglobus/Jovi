# Tasks: an owner cancels an invoice (B591)

Status: approved
Spec approved by: Edan (his answer on #887 and row B591; the details are autopilot defaults, `shape.md` Decisions) on 2026-12-26

- [x] 1. Save spec documentation; contract: `cancelInvoice`, `canceledAt`, `canceledInvoices`, `pnpm contract`
- [x] 2. Red (`test-writer`): `cancelInvoice` into `invoiceRoutes`, `alreadyCanceled` into the errors of
      `payInvoice`, `resendInvoice` and `reviseInvoice` (left out so far: `invoice-rules.test.ts` goes red with it), `pnpm contract`; route and db tests in
      `modules/documents` (`inOrderAtJobRow` for the orders); pgTAP `supabase/tests/cancel_invoice.sql`; the new functions in the
      lists of `business_isolation.sql` and `invoices.sql`; shared rules; web page tests with the route in
      `test/invoice-page.fake.tsx`; the two phone lines
- [x] 3. Green: migrations in the order of `shape.md`, each function from its newest body. Check no other
      `2026122718` version landed
- [x] 4. Green: `documents` module: ports, repo (an answer may have no invoice), route, `email-invoice.ts` reason `canceled`
- [x] 5. Green: `@jovi/shared`: the canceled helper, `withAnswer`, `invoiceActions`, `invoiceCalls`, `REFUSALS`. The phone gets no
      new action from them
- [x] 6. Green: web: card, page, check, History, Create after a cancel, words in `en.ts`
- [x] 7. Green: phone: the word Canceled and the refusal line. `pnpm --filter @jovi/mobile` size check stays green
- [x] 8. Docs: `supabase/AGENTS.md` (definer list, Unpaid), `apps/web/AGENTS.md`, `glossary.md` (Canceled invoice), permission
      matrix, migration note in the PR (two constraints dropped)
- [ ] 9. `pnpm verify` and `pnpm test:db` green, reviews, retro, PR ready
