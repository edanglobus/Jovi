# Tasks: Two accepts at once give one winner (B63)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Write `dispatch.routes.db.test.ts` from `acceptance.md`: two pools, gate, rounds (red, or
      green at once if B13's lock order holds; then show the gate works by seeing it hold both calls)
- [x] 3. If a test fails with two winners, a 500 or 40P01: fix in a new dispatch migration (lock
      the job row first), add a learning (not needed: B13's lock order held; removing `for update of j` turns all six red)
- [x] 4. `pnpm verify` and `pnpm test:db` green, retro done, PR ready
