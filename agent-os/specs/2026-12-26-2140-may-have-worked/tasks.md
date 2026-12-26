# Tasks: one rule for a lost answer, and a job by its exact number (B745)

Status: approved
Spec approved by: autopilot default, from backlog row B745, on 2026-12-26
Edan did not approve it by hand. The search traces to F10 of the product spec, New job to B700; the words for a lost
answer are in no V0 file, so they are under "Defaults" in `shape.md`.

- [x] 1. Spec, and `number` in the contract with `openapi.yaml`
- [x] 2. Failing tests from `acceptance.md` (red). These tests say the old words and change with the spec:
  - Feedback, a 500 or 503 is `failed`: `feedback-steps.test.ts`, web `help-page.dom.test.tsx`, phone `help.test.ts` and
    `help-page.test.ts` (a refusal takes the 500's place where the line is about any other failure)
  - Logo: `use-business-logo.dom.test.tsx` ("Given Remove fails" uses a 503, which this route never answers),
    `set-up-logo.dom.test.tsx` ("a logo that fails (the finish)" answers a 503)
  - The list of functions and argument counts in `business_isolation.sql` and `unpaid_in_job_lists.sql`
- [x] 3. Move `mayHaveWorked`; use it in feedback and `sendBusinessLogo`
- [x] 4. The Logo row reads again (`use-business-logo.ts`)
- [x] 5. Migration `20261228170000_jobs_table_number.sql`, the argument in `jobs-table.repo.ts` and `search-jobs-table.ts`
- [x] 6. New job: `team` and `rate` in the refused reads
- [ ] 7. `pnpm verify` green, reviewers, retro, PR ready
