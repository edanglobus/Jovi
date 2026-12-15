# Tasks: Accept takes the tech's time lock (B140)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Red: pgTAP `supabase/tests/accept_tech_lock.sql` and the two-connection lines in
      `dispatch.routes.db.test.ts` (gate on the tech's advisory lock, rounds)
- [ ] 3. Green: migration `20261215081000_accept_tech_lock.sql` with `dispatch.lock_tech_time`,
      `assign_job` and `accept_offer` calling it; `business_isolation.sql` only if a grant line is needed
- [ ] 4. `pnpm verify` and `pnpm test:db` green, reviewers, retro, PR ready
