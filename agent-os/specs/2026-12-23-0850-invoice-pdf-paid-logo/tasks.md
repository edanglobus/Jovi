# Tasks: an invoice sent again says it is paid (B452, light F16)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation; new words for `resendInvoice` in the contract, `openapi.yaml` made again
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/invoice_paid_copy.sql` (queue item keys) and the
      handler and routes (`invoice-files.test.ts`, `invoice-files.db.test.ts`). One B410 test is
      replaced because its rule changed: "Given an invoice marked paid after the send, when it is
      resent, then the email says it is marked paid and that the PDF is as it was sent". It lives on
      as the "queued before this shipped" line. Change no other existing test's meaning
- [x] 3. Green: migration `20261223225000_invoice_paid_copy.sql`
- [x] 4. Green: `paidMark` in `queue-kinds.ts` (optional), the paid copy in `email-invoice.ts` and
      `invoice-document.ts`
- [x] 5. Docs: `supabase/AGENTS.md`
- [ ] 6. `pnpm verify` green, reviews (code, spec, security, db), retro, PR ready

## Later: the logo (B454)

See `../2026-12-26-1700-invoice-logo`.
