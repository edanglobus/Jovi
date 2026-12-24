# Standards for B535

- `api/http-contract.md`: optional field, 409 with its own code, idempotent write
- `api/modules.md`: the check is in the API, the money stays behind the ledger's door
- `security/permissions.md`: 404 before 409 for a job that is not the caller's
- `global/errors.md`, `global/reuse.md` (one field and one error for both routes), `global/naming.md`
- `testing/tdd.md`, `test-types.md`: API db tests for the lock; `web/app.md`
