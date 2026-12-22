# Tasks: a repeated write answers through today's rights (B407)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22
(product spec: "tech sees only own jobs", "idempotency key per action"; backlog B407)

- [x] 1. Save spec documentation
- [ ] 2. Red (`test-writer`): `platform/idempotency.test.ts`; db route tests in `modules/jobs`; pgTAP
      `supabase/tests/repeat_write_rights.sql`; the two functions in the grant list of
      `business_isolation.sql`. `job-close.repo.test.ts` line "the first answer comes back without
      reading the job" changes to the fresh read: this spec replaces that rule
- [ ] 3. Green: `platform/idempotency.ts`: `Refused`, `onceAsCaller` on top of `onceOnly`
- [ ] 4. Green: migration `20261223050000_repeat_write_rights.sql`: `jobs.closed_job`,
      `jobs.corrected_job`, revokes and grants
- [ ] 5. Green: `estimates.repo.ts`, `job-close.repo.ts`, `job-correct.repo.ts` use it. Remove
      `stored-job-number.ts` and its test (its two db route tests stay)
- [ ] 6. Refactor: `invoices.repo.ts` uses it, its tests unchanged
- [ ] 7. Docs: `http-contract.md` (once-only rule), `supabase/AGENTS.md` (definer list)
- [ ] 8. `pnpm verify` green, retro done, PR ready
