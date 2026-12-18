# Standards for this spec

- `standards/api/http-contract.md`, `modules.md` (analytics reads jobs and ledger only through database doors), `integrations.md` (reuse the `spreadsheet` port)
- `standards/database/money-and-time.md` (months in the business time zone, cents to dollars only at the file edge), `rls.md`, `migrations.md`, `audit-and-delete.md`
- `standards/security/input-and-data.md`, `permissions.md` (check actions live, not roles)
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `naming.md`, `reuse.md`
- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- ADR 0010 (money per business), ADR 0011 (no personal values in audit)
- Patterns to copy: `getMonthInsights` and `analytics.month_numbers` (B26, scope and time zone),
  `exportJobs` (B27, sheets, audit), `getSettlement` (B18, who may read a settlement), the
  history feature (B27 Month detail, states)
