# Standards for this spec

- API: `standards/api/modules.md` (messaging reads jobs only through its doors),
  `standards/api/events.md` (OffersSent through the outbox), `standards/global/logging.md` (no
  push text in logs), `standards/global/naming.md`, `standards/global/errors.md`
- Integrations: `standards/api/integrations.md` (port and fake change together)
- Database: `standards/database/migrations.md` (new migration, replace the function, no merged
  file edited), `standards/database/rls.md`
- Security: `standards/security/input-and-data.md` (only type, city or ZIP and urgency leave the
  API before accept), `standards/security/permissions.md`
- Tests: `standards/testing/tdd.md`, `standards/testing/permission-matrix.md`
