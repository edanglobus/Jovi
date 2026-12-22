# Standards for B410

- `api/http-contract.md` (contract first, once-only with `onceAsCaller`), `api/modules.md`
- `api/integrations.md`: PDF port with a fake; vendor calls outside a transaction; queue `signal`
- `api/events.md`: `InvoiceSent` keeps its payload; the slow work is a queue item
- `database/migrations.md`, `rls.md` (no-caller functions, Storage policies, secret key uses),
  `audit-and-delete.md` (audit columns, erase), `money-and-time.md` (cents, UTC, business day)
- `security/permissions.md`, `security/input-and-data.md` (private bucket, short links, no customer
  contact for techs); ADR 0011, 0015, 0020
- `global/logging.md`, `errors.md`, `naming.md`, `encapsulation.md`, `reuse.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`
