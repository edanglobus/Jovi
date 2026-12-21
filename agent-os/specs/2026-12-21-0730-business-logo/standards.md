# Standards for B148

- `api/http-contract.md` (contract first, DELETE 204, page routes outside `/v1`), `api/modules.md`
  (files owns Storage rows and links; messaging reads through a door and the files `index.ts`)
- `database/migrations.md`, `rls.md` (every table has `business_id` and RLS; secret key uses),
  `audit-and-delete.md`
- `security/permissions.md` (`business.manage`), `security/input-and-data.md` (private bucket under
  `business_id/`, short signed links, type and size checked twice), `security/secrets.md`
- `global/errors.md`, `global/logging.md` (no token, link or file name in logs),
  `global/constants-and-text.md` (`businessLogoFile`), `encapsulation.md`, `naming.md`
- Web: `apps/web/AGENTS.md`, `web/app.md` (thin card, hook, `t()`, tokens, `@jovi/ui`)
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
