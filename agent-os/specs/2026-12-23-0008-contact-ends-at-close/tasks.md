# Tasks: Customer details end for a tech at close (B433)

Status: approved
Spec approved by: Edan on 2026-12-18 (the rule, #206) and 2026-12-22 (parent spec); this slice by the
autopilot run

- [x] 1. Spec: shape, acceptance, tasks. Fix `standards/security/permissions.md`
- [x] 2. Red, database: new `contact_ends_at_close.sql`; move the 24 h lines in `job_search.sql`,
      `job_number.sql`, `customer_history.sql`, `settlement_export.sql` to "closed"; close answer in
      `close_job.sql`. `customer_email.sql` keeps its 24 h line
- [x] 3. Red, API: `estimates.routes.db.test.ts`, `invoices.routes.db.test.ts`, `invoice-files.db.test.ts`,
      `job-close.routes.db.test.ts`; delete the hours test in `job-search.repo.test.ts` (the number is
      gone) and keep its phone digits test
- [x] 4. Red, phone: `saved-reads.test.ts`, `close-outbox.test.ts`, `moved-job.test.ts`
- [x] 5. Merge `pre-develop` once PR 729 is in: its invoice tests move their time too
- [x] 6. Migration `20261223204000_contact_ends_at_close.sql`: the helper, then `create or replace` of
      `matching_jobs`, `settled_rows`, `estimate_note_shown`, `job_answer` (jobs) and `settlement_export`
      (analytics), each from its newest text. Check `hot_query_plans.sql` stays green
- [x] 7. Shared: delete `TECH_CONTACT_HOURS`, fix the descriptions, `pnpm contract`
- [x] 8. Phone: `saved-reads.ts` (order, one line of changes, leaving), `phone-reads.ts` and the door,
      `isGoneCode` moves, then the close, queue and hand back hooks in `tech-job`
- [ ] 9. Docs: helper in `supabase/AGENTS.md`; `code-reviewer`, `security-reviewer`, `db-reviewer`,
      `spec-verifier`; `pnpm verify`; retro
