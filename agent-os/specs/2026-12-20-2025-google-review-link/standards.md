# Standards for B295

- `api/http-contract.md` (contract first, POST for personal search text, PATCH answers the whole
  row), `api/modules.md` (identity owns businesses; no jobs internals), `api/integrations.md`
  (maps port and fake, no vendor call inside a transaction), ADR 0019 (Places API (New) only,
  key in the API only)
- `database/migrations.md`, `rls.md` (definer functions for `jovi_api`, grants),
  `audit-and-delete.md` (`audit.columns` rows for new columns)
- `security/input-and-data.md` (no typed text, Place ID or name in logs), `security/permissions.md`
  (`business.manage`)
- Web: `apps/web/AGENTS.md`, `frontend/*` (thin screens, hooks, `t()`, tokens, `@jovi/ui`)
- `global/encapsulation.md`, `naming.md`, `constants-and-text.md`, `errors.md`, `logging.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
