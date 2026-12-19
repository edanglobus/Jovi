# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, errors listed), idempotency on the save
  (already on `correctJobAmount`; `techPercent` is part of the request hash)
- Database: `standards/database/*`, `supabase/AGENTS.md` (additive migration, `create or replace`
  of `jobs.correct_amount` and `jobs.lock_closed_money`, security definer, `search_path = ''`,
  grants unchanged, pgTAP)
- Money: integer cents, whole percents 0-100 (F4), the split only in the API (`splitPartLines`,
  `balanceChange`), ledger append-only (F5)
- Security: `standards/security/permissions.md` (`job.change_amount_after_close`), business A vs B
- Web: `standards/web/app.md` (logic in plain `.ts`, `t()`, tokens, typed client); shared code
  moves down (`features/ui`), never sideways
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
