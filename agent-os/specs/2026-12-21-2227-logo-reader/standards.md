# Standards for B318

- `database/rls.md` and `security/secrets.md` (secret key uses only as ADR 0015 lists, `sb_secret_`
  only, never logged), `security/input-and-data.md` (private buckets, short signed links)
- `api/integrations.md` (vendor behind a port, a fake, adapter picked in
  `index.ts` from config), `api/modules.md`, `encapsulation.md`
- `database/migrations.md` (additive, new file, drop and recreate for a return type change),
  `audit-and-delete.md` (rows are marked, never deleted)
- `global/logging.md` (counts only; no key, token, path or link), `global/errors.md`, `naming.md`
- `testing/tdd.md`, `test-types.md`; pgTAP in `supabase/tests`
