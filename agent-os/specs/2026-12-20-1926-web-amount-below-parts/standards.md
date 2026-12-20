# Standards for this spec

- Web: `standards/web/app.md` (logic in plain `.ts`, `t()`, tokens, `features/ui` `Dialog`)
- API use: `standards/api/http-contract.md` (idempotency key reuse, error codes from the contract)
- Money: integer cents (`Cents`), shown with `formatMoney`; no split in the app
- Security: `standards/security/permissions.md` (`job.change_amount_after_close`, the API checks)
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
