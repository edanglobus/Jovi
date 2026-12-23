# Standards for B452

- `api/integrations.md`: ports with fakes, vendor calls outside a transaction, the queue's `signal`
- `api/modules.md`, `global/encapsulation.md`
- `api/http-contract.md`: words of `resendInvoice`, `openapi.yaml` made by `pnpm contract`
- `database/migrations.md`, `rls.md` (functions with no caller)
- `database/money-and-time.md`: the paid day is the business's own day
- `global/logging.md`, `errors.md`, `naming.md`
- `testing/tdd.md`, `test-types.md`, `permission-matrix.md`

Later, for the logo (B454, waits for #795): the files door only, `rls.md` (uses of the secret key),
`security/input-and-data.md` (an uploaded picture is not trusted), ADR 0015.
