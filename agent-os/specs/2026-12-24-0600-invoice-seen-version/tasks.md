# Tasks: editing and sending an invoice check what the person saw (B570)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation; contract: `updatedAt` and `invoice_changed` on `editInvoice` and
      `sendInvoice`, `pnpm contract`. The API takes the field but ignores it until task 4
- [x] 2. Red (`test-writer`): `invoices.routes.db.test.ts` (`inOrderAtJobRow` for the orders), pgTAP
      in `supabase/tests/invoices.sql`, the new signatures in `business_isolation.sql`, web page
      tests with the check in `test/invoice-page.fake.tsx` (`editInvoice` must not save `updatedAt`
      from the body). In place: the two lines under "Replaces", in `invoice-draft.dom.test.tsx` and
      `invoice-send.dom.test.tsx`; "nothing is written" / "nothing is sent" of
      `invoice-changed.dom.test.tsx` and `invoice-paid.dom.test.tsx` now means the write is refused
      and the saved invoice stays. Some 400, 404 and "as before" lines may pass at once
- [x] 3. Green: the migration, from the newest bodies (`shape.md`, Database)
- [x] 4. Green: documents module: ports, repo, the refusal's message
- [x] 5. Green: web: `api.ts`, `use-invoice-draft.ts`, `use-invoice-actions.ts`, `invoices.ts`; delete
      the reads and helpers they replace
- [x] 6. Docs: `supabase/AGENTS.md` (beside the B486 bullet), `apps/web/AGENTS.md` (the invoices
      bullet says a save and a send read first)
- [ ] 7. `pnpm verify` and `pnpm test:db` green, retro done, PR ready
