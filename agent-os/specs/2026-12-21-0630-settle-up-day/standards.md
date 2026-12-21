# Standards for B195

- `api/http-contract.md` (contract first, PATCH answers the whole row), `api/modules.md`
  (identity owns businesses; analytics reads through its own SQL door)
- `database/migrations.md`, `rls.md`, `audit-and-delete.md` (`audit.columns` row)
- `security/permissions.md` (`business.manage` to change; history for any member)
- `database/money-and-time.md` (time in UTC, days read in the business time zone)
- Phone and web: `apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`, `mobile/*`, `web/*` (thin screens,
  hooks, `t()`, tokens, `@jovi/ui`)
- `global/encapsulation.md`, `naming.md`, `constants-and-text.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
