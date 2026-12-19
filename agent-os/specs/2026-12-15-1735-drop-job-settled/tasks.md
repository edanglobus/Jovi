# Tasks: drop the dead job_settled answer (B162)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Red: `job-correct.routes.db.test.ts` (settled fix through the API, permissions), the
      contract test without `job_settled`, the pgTAP "function is gone" check
- [x] 3. Green: contract `correctJobAmount` errors and `closeSettlement` summary, `pnpm contract`;
      remove `settled` / `job_settled` from the jobs port, repo, use case, route and their unit
      tests; migration `20261215183000_drop_job_is_settled.sql`; `settlement.sql` grant check
- [x] 4. `scripts/db-test.sh`, `pnpm test:db`, `pnpm verify` green, reviewers (db-reviewer too),
      PR notes the DROP, retro, PR ready
