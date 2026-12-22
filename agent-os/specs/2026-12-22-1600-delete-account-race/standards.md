# Standards for this spec

- Database: `standards/database/migrations.md` (new file, `create or replace`, merged migration
  never edited), `standards/database/rls.md` (definer, `search_path = ''`, grants unchanged)
- Security: `standards/security/permissions.md`
- Tests: `standards/testing/tdd.md`, `standards/testing/test-types.md` (db tests on two
  connections for races), learnings 2026-12-14 [db] and [db-tests] (lock order, forced-order gate)
