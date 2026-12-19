# Standards for B63

- `testing/test-types.md`: DB API test, `*.db.test.ts` next to code, runs in `pnpm test:db` only
- `testing/tdd.md`: one test per acceptance line, same words; never skip or weaken a test
- `database/migrations.md` (only if a fix is needed): new migration, never edit a merged one
- `global/encapsulation.md`: the test imports the harness only through `platform/testing/index.ts`
- Learnings 2026-12-14 [db]: lock the parent (job) row first in every function that touches it
- ADR 0014 (API role `jovi_api`): the tests run as a login copy of it, not as superuser
