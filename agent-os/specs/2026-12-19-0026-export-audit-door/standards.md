# Standards for B265

- `database/*`: definer function with `search_path = ''`, granted only to `jovi_api`, live `platform.can` check; additive migration, never edit a merged one; list it in `business_isolation.sql`
- `security/permissions.md`: 8.6 matrix (export: owner yes, tech own only); checked live in the database; 404 for not a member, 403 for a missing action
- `api/http-contract.md`: contract first; `pnpm contract` after any contract text change
- ADR 0011 (audit keeps no personal value), learning 2026-12-18 (#388: own audit door per export kind)
- `global/encapsulation.md`: module's one door; the repo port in `application/ports.ts`
- `testing/tdd.md`: Given/When/Then names, tests next to code
