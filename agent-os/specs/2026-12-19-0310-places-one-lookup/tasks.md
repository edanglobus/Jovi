# Tasks: Places cost, one paid lookup per picked job (B226)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Spec: shape, acceptance, standards (no route or contract change; migration
      `20261219150000_picked_places.sql`)
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/picked_places.sql`, `business_isolation.sql`
      lines; jobs `place-lookup`, `resolve-address`, create and edit tests with a counting fake
- [x] 3. Green, database: `jobs.picked_places`, `jobs.remember_pick`, `jobs.picked_place`,
      daily cleanup on pg_cron
- [x] 4. Green, API: resolve remembers the pick; create and edit read it first; create checks the
      job id and edit finds the job before any paid call; `placeLookup` catches a right check error
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
