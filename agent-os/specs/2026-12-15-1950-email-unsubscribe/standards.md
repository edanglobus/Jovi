# Standards for B125

- `api/http-contract.md` (pages are a new small contract list; add a "Pages" section),
  `api/modules.md` (messaging reads business details through an identity door function),
  `api/integrations.md` (B123 port, fake default)
- `global/config.md` (fail fast, names never values, `.env.example`, Terraform in the same PR),
  `security/secrets.md` (`EMAIL_LINK_SECRET` only in Secret Manager)
- `security/input-and-data.md` (no personal data in URLs or logs, escape output),
  `security/permissions.md`
- `database/migrations.md`, `rls.md`, `audit-and-delete.md` (hash personal, append-only list)
- `global/encapsulation.md`, `naming.md`, `constants-and-text.md`, `errors.md`, `logging.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
