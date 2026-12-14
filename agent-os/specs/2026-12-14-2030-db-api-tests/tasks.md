# Tasks: DB-backed API tests as jovi_api (B49)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Write failing tests from `acceptance.md` (red): harness, routes, permissions, CI check
- [x] 3. Harness `apps/api/src/platform/testing/` (`startTestDb`, `openDb`, `app`, `signUp`, `tokenFor`, `stop`)
- [x] 4. `vitest.db.config.ts`, exclude `*.db.test.ts` from the default config, `test:db` scripts
- [x] 5. CI `db` job: Node, pnpm, install, `pnpm test:db` with `TEST_DATABASE_URL`
- [x] 6. Docs: `standards/testing/test-types.md` (DB-backed API row), `apps/api/AGENTS.md`, ADR 0014 consequences
- [x] 7. `pnpm verify` and `pnpm test:db` green, retro done, PR ready
