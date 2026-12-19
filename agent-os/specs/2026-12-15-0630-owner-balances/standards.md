# Standards for this spec

- `standards/api/http-contract.md`, `standards/api/modules.md` (read other modules through doors)
- `standards/database/migrations.md`, `rls.md`, `money-and-time.md` (new migration, `create or replace`, no table change; integer cents)
- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `reuse.md`, `naming.md`
- `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- ADR 0010 (many businesses): every call names its business
- Base: `../2026-12-14-0600-ledger-balance/`, `../2026-12-14-0700-settlement/`,
  `../2026-12-14-2034-tech-ledger-lines/` (B91 `LedgerLines`), `../2026-12-15-0142-ledger-line-labels/`
  (pattern: an answer grows a field through `create or replace`)
- Mobile base: B19 `features/money` (`balance.ts`, `BalanceCards`), spec `../2026-12-14-1620-close-job-screens/`
