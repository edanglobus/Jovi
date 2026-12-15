# Standards for this spec

- `standards/api/http-contract.md` (lists, cursor, access), `standards/api/modules.md`
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `naming.md`
- `standards/database/migrations.md`, `rls.md`, `audit-and-delete.md` (soft delete), `money-and-time.md`
- `standards/security/input-and-data.md`, `permissions.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- ADR 0010 (one list across businesses, business filter, money per business), ADR 0011 (personal fields)
- Patterns to copy: `listNotifications` (cross-business list, `noBusinessCheck`, `assertMember`
  on the filter, `platform/cursor`), `jobs.board` and `jobs.calendar` (definer read as caller,
  `identity.member_name`, `jobs.job_start`)
