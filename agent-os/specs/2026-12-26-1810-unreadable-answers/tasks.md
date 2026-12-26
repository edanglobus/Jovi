# Tasks: an answer we cannot read is our error (B742)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

- [x] 1. Spec
- [x] 2. Failing tests (red) for the API, the database and the restore check. Change the old 400 test in `http.test.ts`
- [x] 3. The safe error in `platform/`, used by `serializeError` and `createErrorHandler`
- [x] 4. `mountRoute` makes its own 400; `toAppError` has no zod case; `runHandler` goes
- [x] 5. `20261228110000_re_erase_ends_open_jobs.sql`. Look again for a newer `customers.re_erase` in open PRs first
- [x] 6. `restore-check.mjs`: `MAY_GROW` and the open jobs of listed customers
- [x] 7. Docs: `standards/api/http-contract.md` (the rule holds for every route, not only typed ones), `supabase/AGENTS.md` (the replay ends open jobs)
- [x] 8. `pnpm test:db`, `pnpm test:restore`, `pnpm verify` green, reviews (code, security, spec, db) with no blockers
- [x] 9. Fixes from the reviews: one `safeReporter`, one `errorText`, `AggregateError`
- [ ] 10. Retro, PR ready
