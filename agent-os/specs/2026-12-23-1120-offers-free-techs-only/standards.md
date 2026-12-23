# Standards for B501

- `api/http-contract.md`: an optional field and new answer fields only; `openapi.yaml` from `pnpm contract`
- `database/migrations.md` (works with the running API, a new file), `rls.md` (definer functions, grants)
- `security/permissions.md`: `job.assign` and `job.view_all`, never a role
- `api/events.md`: `OffersSent` in the same transaction, only when someone is asked
- `global/errors.md`, `global/reuse.md` (one overlap rule), `global/naming.md`, `global/comments.md`
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`; `web/app.md`
