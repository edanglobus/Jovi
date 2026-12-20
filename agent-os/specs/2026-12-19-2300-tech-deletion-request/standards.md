# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, permission route, error codes),
  `standards/api/modules.md` (identity `index.ts` is the only door)
- Database: `standards/database/audit-and-delete.md` (ADR 0011, signal-like append-only table
  like `platform.erased_customers`), `migrations.md` (new file, never edit a merged one), `rls.md`
  (definer doors granted to no one or only `jovi_api`, `search_path = ''`), `supabase/AGENTS.md`
- Security: `standards/security/permissions.md` (actions, not roles: new `team.erase`; live
  `platform.can` before any change)
- Money: `standards/database/money-and-time.md` (ledger append-only; nothing of money changes)
- Tests: `standards/testing/tdd.md`, `test-types.md` (pgTAP), `permission-matrix.md`
- Words: `standards/global/naming.md`, `agent-os/product/glossary.md`
