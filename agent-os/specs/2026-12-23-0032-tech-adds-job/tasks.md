# Tasks: a tech adds a job for a business (B435)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec `2026-12-22-2200-tech-web-accounts`, slice derived by autopilot)

- [x] 1. Spec; contract `addOwnJob` and `undoOwnJob` defined and exported, not in `jobRoutes` yet; key `job.add_own`
      with its catalog migration
- [x] 2. Red, contract: both routes in `jobRoutes`, list access on the address routes, `job_added` and `addedJob`,
      descriptions of `workContactSchema.email` and `customerId`; `pnpm contract`
- [x] 3. Red, SQL: the three new files, `business_isolation.sql`, `create_business` role lines
- [x] 4. Red, API: routes, use cases, repo and queue handler tests; words of the category in both apps
- [x] 5. Migration: tech role and `create_business`, `jobs.tech_adds`, add, undo, notice; then the reads of the table in
      `shape.md` through one contact helper. `hot_query_plans.sql` stays green
- [x] 6. API: list access, use cases, repo, routes, queue handler, wired in `index.ts` and `app.ts`
- [x] 7. Words in `apps/web` and `apps/mobile` `en.ts`; `architecture.md` doors, `supabase/AGENTS.md`, F17 in
      `product-spec.md`
- [x] 8. `pnpm verify` and `pnpm test:db` green, reviewers (code, spec, security, db), retro, PR ready
