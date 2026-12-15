# Standards for this spec

- `standards/api/http-contract.md`, `standards/api/modules.md`
- `standards/database/migrations.md` (expand then contract, index in its own file), `rls.md`,
  `audit-and-delete.md` (soft delete keeps the number)
- `standards/global/constants-and-text.md` (`JOB_NUMBER_START`), `encapsulation.md`, `naming.md`
- `standards/security/input-and-data.md`, `permissions.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- ADR 0010 (one list across businesses)
- Patterns to copy: per-key `pg_advisory_xact_lock` in `jobs.create_job`; `jobs.search_jobs`
  term handling (B24); `jobRow` in `jobs.repo.ts`
