# Tasks: an invoice email that failed for good (B451)

Status: approved
Spec approved by: autopilot default (project instruction 8: small and reversible) on 2026-12-23.
Edan was not asked; two questions are in `shape.md`

- [x] 1. Spec; `emailFailedAt` in the contract and `openapi.yaml`, answered null for now
- [x] 2. Red, SQL: `invoice_email_failed.sql`; `settle_invoice_email` in the `business_isolation.sql` list
- [x] 3. Red, contract and words: the category in `messaging.ts` (audience, channel), settings count 13 to 14,
      word tests on web, phone and push; `pnpm contract`
- [x] 4. Red, API: handler tests, `app.test.ts` handler list, `invoice-files.db.test.ts`
- [x] 5. Migration `20261223221000_invoice_email_failed.sql`
- [x] 6. API: `settleEmail` in the port and repo, the second queue kind and handler, `emailFailedAt` from the row
- [x] 7. Words in both `en.ts` files and `push/words.ts`
- [x] 7b. Phone: a tap on the notice opens the job (`tapAction` and `TapTarget` to `/owner-job/[jobId]`, the
      existing screen)
- [x] 8. Docs: `architecture.md` (documents row and doors), F17 owner list in `product-spec.md`, `rls.md` (no caller
      functions), a new bullet in `supabase/AGENTS.md`
- [ ] 9. Reviews (code, spec, security, db), `pnpm verify`, `pnpm test:db`, retro, PR ready
