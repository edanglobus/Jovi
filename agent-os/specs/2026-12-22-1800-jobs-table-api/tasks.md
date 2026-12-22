# Tasks: Jobs table API (B371)

Status: approved
Spec approved by: Edan (UX review and UI shift v4 specs, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation and the contract (`searchJobsTable`, not in `jobRoutes` yet)
- [ ] 2. Red: add the route to `jobRoutes`, `pnpm contract`, contract and route tests, repo and cursor tests, pgTAP (rules, rows, groups, totals, permissions, plan)
- [ ] 3. Migration: `jobs.late_since`, `jobs.needs_you`, `identity.member_phone`, the shared filter function, `jobs.search_jobs` on top of it, `jobs.jobs_table`
- [ ] 4. API: port, repo, `searchJobsTable` with its cursor, route, wiring
- [ ] 5. `supabase/AGENTS.md`: where the "needs you" rule lives, for B375
- [ ] 6. `pnpm verify` and `pnpm test:db` green, reviews, retro, PR ready
