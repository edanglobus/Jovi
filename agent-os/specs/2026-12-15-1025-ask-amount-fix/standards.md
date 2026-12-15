# Standards for this spec

- `standards/api/http-contract.md`, `standards/api/modules.md` (read other modules through doors)
- `standards/database/migrations.md`, `rls.md`, `audit-and-delete.md`, `money-and-time.md`
  (new table with `business_id` and RLS, trigger on append-only `ledger.entries` only reads it)
- `standards/security/permissions.md`, `input-and-data.md` (note is user text, capped)
- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `reuse.md`, `naming.md`
- `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- ADR 0010 (many businesses): every call names its business
- Base: `../2026-12-14-0600-ledger-balance/` (correct-amount), `../2026-12-15-0450-settled-fix/`
  (B70), `../2026-12-14-2034-tech-ledger-lines/` (B91 `LedgerLines`), `../2026-12-15-0552-job-number/`
