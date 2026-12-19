# Standards for this spec

- `standards/security/secrets.md` (no secret in logs or argv), `standards/security/input-and-data.md` (dump holds personal data: never kept)
- `standards/database/money-and-time.md` (append-only ledger, cents), `standards/database/audit-and-delete.md`
- `standards/global/folder-structure.md` (`scripts/`), `standards/global/reuse.md` (reuse `db-smoke.mjs`)
- `standards/testing/tdd.md`
- `infra/README.md` (GitHub environments: `dev` secrets only for `develop`)
