# Tasks: text rules for the other job texts, own job before the lock (B552, B553)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23 (security review of #819)

- [x] 1. Spec
- [ ] 2. Red: contract tests (`jobs`, `customers`, `ledger`, `analytics`), route tests on a real database (`job-close`, cancel, job types, customers, jobs table, `estimates`, `invoices`, job status), the lock tests as in `own-jobs.routes.db.test.ts`, pgTAP for the policy, app and `close-outbox` tests
- [ ] 3. Contract: shared text rules in one file, input-only part line, reasons, `q`, `editCustomer`; `pnpm contract`
- [ ] 4. Apps: clean where `shape.md` says; saved offline closes cleaned on read
- [ ] 5. Migration `20261224010000_own_job_before_lock.sql`: three functions and `jobs_read`
- [ ] 6. Docs: `rls.md`, `supabase/AGENTS.md`
- [ ] 7. `pnpm verify` green, reviewers (code, security), retro
