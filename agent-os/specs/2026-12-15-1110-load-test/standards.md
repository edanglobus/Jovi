# Standards for this spec

- `standards/global/folder-structure.md` (`scripts/` holds repo tooling; name `scripts/load/`),
  `naming.md`, `comments.md`, `coding-style.md`, `config.md` (env read in one place per script)
- `standards/security/secrets.md` (per-run key, never printed or uploaded), `input-and-data.md`
  (quote SQL values), `permissions.md` (tokens carry only seeded businesses)
- `standards/database/money-and-time.md` (cents, UTC in the seed), `audit-and-delete.md` (seed
  adds only; ledger append-only)
- `standards/testing/tdd.md`, `test-types.md` (unit tests next to code, no real network)
- `standards/git/hooks.md`, `pull-requests.md`
- Patterns to copy: `scripts/db-test.sh` and the `db` job in `ci.yml` (runner Postgres, stub,
  migrations), `startTestDb` (login role in `jovi_api`), `scripts/db-smoke.mjs` (never print a
  secret value), `scripts/*.test.mjs` (`node --test`)
