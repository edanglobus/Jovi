# Tasks: the owner sees an email that waits (B525)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-25
The picks in `shape.md` under "Our defaults" are ours

- [x] 1. Spec
- [x] 2. Contract: `emailWaitsUntil` in `estimates.ts` and `invoices.ts`, null in the repos and every fake; `pnpm contract`
- [x] 3. Red, SQL: `supabase/tests/email_waits.sql`; the two `hold_` functions in the `jovi_api` list of `business_isolation.sql`
- [x] 4. Red, API: `estimate.page.db.test.ts`, `invoice-files.test.ts`, `invoice-files.db.test.ts` (add to the B467 and B526 blocks).
      A test that counts a send and its resends as separate emails must run the queue between them
- [x] 5. Red, shared, web and phone: `estimate-rules`, `estimate-email.dom`, `invoice-email.dom`, both job drawer tests,
      `estimate-send` and `estimate-card`
- [x] 6. Migration `20261226030000_email_waits.sql`. Look again for a newer one in open PRs first
- [x] 7. API: `holdEmail` in both repos and ports, `estimate-email.ts`, `email-invoice.ts`
- [x] 8. `emailMark`, web banners, badges and words, then the phone's words
- [x] 9. Docs: `supabase/AGENTS.md`, and `standards/api/events.md` when its text on `TryLater` changes
- [ ] 10. Reviews (code, spec, security, db), `pnpm verify`, `pnpm test:db`, retro, PR ready
