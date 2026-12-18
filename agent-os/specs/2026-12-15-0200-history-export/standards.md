# Standards for this spec

- `standards/api/http-contract.md`, `modules.md` (analytics reads jobs only through its door), `integrations.md` (ExcelJS behind a port, with a fake)
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `naming.md`, `reuse.md`
- `standards/database/money-and-time.md` (cents to dollars only at the file edge, dates in the business time zone), `audit-and-delete.md`
- `standards/security/input-and-data.md`, `permissions.md`
- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- ADR 0010 (lists across businesses, money per business), ADR 0011 (no personal values in audit)
- Patterns to copy: `searchJobs` (B24, filters and visibility), `getMonthInsights` and the
  insights feature (B26, month bounds in the business time zone, tiles, states), `email`
  integration (port, adapter, fake)
