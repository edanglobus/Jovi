# Tasks: Picked places hardening (B270)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Spec: shape, acceptance, standards (no route or contract change; migrations
      `20261219200000`, `20261219200100`, `20261219200200`)
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/job_id_state.sql` (new), new lines in
      `supabase/tests/picked_places.sql` (second person, foreign key)
- [x] 3. Green: index on `jobs.picked_places (user_id)`; delete orphan picks, add
      `picked_places_user` `not valid` with `on delete cascade`; validate it in its own migration
- [ ] 4. `pnpm verify` and `scripts/db-test.sh` green, reviews, retro, PR ready
