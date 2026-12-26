# Standards for B454

- `database/rls.md`, `security/secrets.md`, ADR 0015: the secret key only signs, only `logos`, only this handler
- `security/input-and-data.md`: an uploaded picture is not trusted
- `api/integrations.md`: ports with fakes, vendor calls outside a transaction, the queue's `signal`
- `api/modules.md`, `global/encapsulation.md`: `documents` gets bytes through the files door
- `database/migrations.md`: additive, new file; no-caller definer functions
- `global/logging.md`, `errors.md`, `naming.md`
- `testing/tdd.md`, `test-types.md`, `permission-matrix.md`
