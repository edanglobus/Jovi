# Standards for B508

- `api/http-contract.md`: words in the contract, `openapi.yaml` from `pnpm contract`, idempotent write
- `api/events.md`: outbox rows in the close's transaction
- `database/migrations.md` (works with the running API, a new file), `rls.md` (definer functions, grants),
  `money-and-time.md` (cents, UTC, append-only ledger), `audit-and-delete.md`
- `security/permissions.md`: `job.view_all`, never the owner role
- `global/errors.md`, `global/reuse.md` (one rule for close and preview), `global/naming.md`, `global/comments.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`: pgTAP, API db tests for the races
- `web/app.md` for the last task
