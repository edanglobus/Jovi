# Tasks: Owner sees who is unavailable (B149)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; issue #172 point 6) on 2026-12-15

- [x] 1. Spec: shape, acceptance, standards; contract `listUnavailableTechs` in
      `contract/dispatch.ts`, exported, not in `dispatchRoutes` yet
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/unavailable_techs.sql`; route test in a new
      `apps/api/src/modules/dispatch/adapters/http/unavailable.routes.db.test.ts` (open PR #241
      edits `dispatch.routes.db.test.ts`); add the route to `dispatchRoutes`, `pnpm contract`,
      stage `openapi.yaml`; mobile tests in `pick-techs.test.ts` and `board.test.ts`
- [x] 3. Green, database: migration (timestamp after `20261215081000`) with
      `dispatch.unavailable_techs(uuid)`, definer, `platform.can(..., 'job.view_all')`, grants
- [x] 4. Green, API: application function + repo + route in `apps/api/src/modules/dispatch`
- [x] 5. Board `techId` (after PR #240 merges; merge `origin/pre-develop` first): new migration
      replacing the board row with `tech_id`, `boardJobSchema.techId`, `board.repo.ts` mapping
- [x] 6. Mobile picker: `pickRows` takes the unavailable ids (mark, order, not tickable), the
      flow loads both reads, i18n `newJob.pick.unavailable`
- [x] 7. Mobile board: hook asks the list with the board, row detail with
      `board.techUnavailable`, no error state from the list
- [ ] 8. `pnpm verify` green, reviews, retro, PR ready
