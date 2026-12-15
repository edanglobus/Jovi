# Standards for this spec

- `standards/api/http-contract.md` (contract first, 404 for another business), `modules.md` (identity's own schema function)
- `standards/database/migrations.md`, `rls.md` (security definer, `search_path = ''`, execute only for jovi_api)
- `standards/database/money-and-time.md` (UTC stored, shown in the business time zone)
- `standards/security/permissions.md` (member check live in the database, ADR 0010)
- `standards/mobile/features.md` (logic in hooks and pure helpers, no screen change)
- `standards/global/naming.md`, `reuse.md`
- `standards/testing/tdd.md`, `permission-matrix.md`
- Pattern: `analytics.business_time_zone` (migration 20261215053200), `listJobTypes` handler (`assertMember`)
