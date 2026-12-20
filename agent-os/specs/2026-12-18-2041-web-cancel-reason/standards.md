# Standards for this spec

- Web: `standards/web/app.md` (thin components, logic in plain `.ts`, `t()`, tokens, typed
  client); feature doors (`index.ts`); stay out of `features/insights` (B247 in flight)
- Security: `standards/security/permissions.md` (actions, not roles: `job.cancel`; the web hides
  by action for display only, the API checks every call); the reason is not logged
- API contract: `standards/api/http-contract.md` (reused route, no change)
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
