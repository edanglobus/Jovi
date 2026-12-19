# Standards for this spec

- `standards/api/http-contract.md`, `modules.md` (analytics reads jobs and ledger only through database doors)
- `standards/database/money-and-time.md` (days and months in the business time zone), `rls.md`, `migrations.md`
- `standards/security/input-and-data.md` (no customer data in the answer), `permissions.md` (check actions live, not roles)
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `naming.md`, `reuse.md` (share the export file writer, no copy)
- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- Patterns to copy: `analytics.settlement_export` and `exportSettlement` (B71, who may read a settlement, jobs door), `listSettlements` (cursor paging), the history feature (B27/B71 list, states, export share sheet)
