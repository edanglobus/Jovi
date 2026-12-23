# Tasks: text rules for the other job texts, own job before the lock (B552, B553)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23 (security review of #819)

- [x] 1. Spec
- [x] 2. Red: contract tests (`jobs`, `customers`, `ledger`, `analytics`), route tests on a real database (`job-close`, cancel, job types, customers, jobs table, `estimates`, `invoices`, job status), the lock tests as in `own-jobs.routes.db.test.ts`, app and `close-outbox` tests
- [x] 3. Contract: shared text rules in one file, input-only part line, reasons, `q`, `editCustomer`; `pnpm contract`
- [x] 4. Apps: clean where `shape.md` says; saved offline closes cleaned on read
- [x] 5. Migration `20261224010000_own_job_before_lock.sql`: three functions
- [x] 6. Docs: `rls.md`, `supabase/AGENTS.md`
- [ ] 7. `pnpm verify` green (done), reviewers (code, security), retro
