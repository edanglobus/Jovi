# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, errors listed), idempotency on the save
  (already on `correctJobAmount`; the reason is part of the request hash)
- Database: `standards/database/*`, `supabase/AGENTS.md` (additive migration, security definer,
  `search_path = ''`, grants, pgTAP), ADR 0011 (audit: `reason` is personal)
- Money: ledger append-only (F5), integer cents, the split only in the API
- Security: `standards/security/permissions.md` (`job.change_amount_after_close`,
  `balance.view_own` / `balance.view_all`), business A vs B
- Web: `standards/web/app.md` (logic in plain `.ts`, `t()`, typed client)
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
