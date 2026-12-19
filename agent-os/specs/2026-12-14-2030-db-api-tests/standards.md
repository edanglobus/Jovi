# Standards for B49

- `testing/test-types.md`: a new DB-backed API test type (`*.db.test.ts`, `pnpm test:db`); update it
- `testing/tdd.md`: tests from acceptance, never skip or weaken a test; no silent skip
- `security/permissions.md`: deny by default; the API runs with `jovi_api`'s grants only
- `security/secrets.md`: the login role's password is random per run, never in code or logs
- `global/folder-structure.md`: helper in `apps/api/src/platform/testing/` with `index.ts`, tests next to code
- `global/encapsulation.md`: the helper's only door is `index.ts`; production code never imports it
- `global/config.md`: production env only in `platform/config.ts`; the test harness reads `TEST_DATABASE_URL`
- ADR 0014 (API role `jovi_api`, `asCaller`), ADR 0010 (businesses claim)
