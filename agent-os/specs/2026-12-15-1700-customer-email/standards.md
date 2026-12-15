# Standards for this spec

- `standards/api/http-contract.md` (body and answer change, `pnpm contract`, idempotent close),
  `standards/api/modules.md` (jobs reaches customers only through a door function)
- `standards/database/migrations.md`, `rls.md`, `audit-and-delete.md` (email personal, ADR 0011;
  erase clears it, B59)
- `standards/security/input-and-data.md` (email checked at the edge, no personal data in logs or
  URLs), `permissions.md` (actions, not roles)
- `standards/global/encapsulation.md`, `naming.md`, `reuse.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
- Earlier specs: `2026-12-13-2115-customers-lookup`, `2026-12-13-2230-create-job`,
  `2026-12-14-0400-close-job`, `2026-12-15-0059-customer-erase`, `2026-12-15-0157-customer-history`
