# Standards

- `database/rls.md`: RLS on, no policy, no grant; the table joins its list of tables with no `business_id`
- `database/migrations.md`: one new migration, `20261229100000_admin_door.sql`; works with the version already running
- `database/audit-and-delete.md`: no `business_id`, so no audit trigger. The change history is `billing.admin_changes` (B681)
- `security/permissions.md`: deny by default; the API checks and the database checks again
- `security/secrets.md`: no admin's email or id in the repo, which is public
- `api/http-contract.md`: contract first; `noBusinessCheck` says why
- `global/errors.md`, `global/logging.md`: ids and codes only
- `testing/tdd.md`, `testing/test-types.md`: pgTAP for the functions, a `.db.test.ts` for the route through both checks
- `infra/README.md`, exit plan: new `auth.*` objects go into `scripts/db/supabase-only.json` and `supabase-stub.sql`
