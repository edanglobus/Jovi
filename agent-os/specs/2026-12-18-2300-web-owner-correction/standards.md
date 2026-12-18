# Standards for this spec

- Web: `standards/web/app.md` (thin pages, logic in plain `.ts`, `t()`, tokens, typed client)
- API: `standards/api/http-contract.md` (contract first, `defineRoute`, errors listed),
  idempotency on the save (already on `correctJobAmount`)
- Database: `standards/database/*` (security definer, `search_path = ''`, grant to `jovi_api`
  only, pgTAP test), `supabase/AGENTS.md`
- Money: integer cents (`Cents`), the split only in the API (`splitPartLines`, `balanceChange`)
- Security: `standards/security/permissions.md` (action `job.change_amount_after_close`, checked
  in the route and live in the database), business A vs B
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
