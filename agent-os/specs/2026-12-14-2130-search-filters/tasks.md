# Tasks: Search and filters on the job list (B24)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract: `searchJobs`, `jobListItemSchema`, `MAX_SEARCH_IDS`, `PHONE_SEARCH_MIN_DIGITS`, `TECH_CONTACT_HOURS` (shape.md). Defined, not yet in `jobRoutes`
- [ ] 3. Tests (red): add `searchJobs` to `jobRoutes`, `pnpm contract`, `pnpm format`, commit `openapi.yaml`; pgTAP for `jobs.search_jobs` and `customers.search_ids` (scope, 24 h window, filters, escaping); repo and route tests; DB-backed 10k-job speed test (`pnpm test:db`)
- [ ] 4. Migration: `pg_trgm`, four `jobs.jobs` indexes, `customers.search_ids` door, `jobs.search_jobs`; repo, use case, route with `assertMember` on `businessId` (green)
- [ ] 5. `pnpm verify` green, reviewers (`db-reviewer`, `security-reviewer`), retro, PR ready
