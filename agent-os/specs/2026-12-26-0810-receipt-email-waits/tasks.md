# Tasks: a done job says when its emails wait (B692)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26
The picks in `shape.md` under "Autopilot defaults" are ours

- [x] 1. Spec, the three contract fields and `openapi.yaml`
- [x] 2. Red, SQL: `supabase/tests/receipt_email_waits.sql`; new functions in the grants of `business_isolation.sql`; the column lists
      in `receipt_sent_mark.sql` and `review_request_email.sql`; `job_detail` tests that match the whole answer
- [x] 3. Red, API: `receipt.test.ts`, `review-request.test.ts`, their repo db tests, `job-detail.repo.test.ts`, `job-detail.routes.test.ts`
- [x] 4. Red, web and phone: `done-job-emails.dom.test.tsx` in `features/jobs`, `past-job.test.ts`
- [x] 5. Migrations `20261227050000_receipt_email_waits.sql` and `20261227050100_validate_receipt_email_waits.sql`. Look again for a newer one in open PRs first
- [x] 6. API: the holds and the failed mark in the two repos and ports, `receipt.ts`, `review-request.ts`, `job-detail.repo.ts`
- [x] 7. Web part and words, the shared time text in `features/ui`; the phone's two lines
- [x] 8. Docs: `supabase/AGENTS.md`, `standards/database/audit-and-delete.md` if its line on `receipt_sends` changes
- [ ] 9. `pnpm verify`, `pnpm test:db`, phone bundle and web first load measured, reviews (code, spec, security, db), retro, PR ready
