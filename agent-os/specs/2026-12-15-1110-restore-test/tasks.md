# Tasks: Monthly restore test (B183)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Failing tests: `scripts/restore-check.test.mjs` (check, workflow) and
      `scripts/restore/restore.db.test.mjs` with `scripts/restore/seed.sql` (red)
- [x] 3. `scripts/restore-check.mjs` (reuse `pgEnv`, `createdSchemas`, `missingMigrations` from
      `scripts/db-smoke.mjs`), `scripts/restore/dump.sh`, `scripts/restore/restore.sh`,
      root script `test:restore` (green), refactor
- [x] 4. `.github/workflows/restore-test.yml` (start, restore, self-test jobs)
- [x] 5. Docs: `infra/README.md` (restore test, how to run it by hand),
      `standards/global/folder-structure.md` (`scripts/restore/`), `supabase/AGENTS.md` one line
- [x] 6. Run `pnpm test:restore` locally on Postgres 16; `pnpm verify` green, retro done, PR ready
