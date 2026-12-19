# Standards for this spec

- `standards/api/http-contract.md` (answer change, `pnpm contract`), `standards/api/modules.md`
  (jobs reads customers only through a customers function)
- `standards/database/migrations.md` (new migration, never edit a merged one; definer function
  replaced with the same grants), `rls.md`
- `standards/security/input-and-data.md` (email is personal, ADR 0011; no email in logs),
  `permissions.md` (who created the job decides, #310)
- `standards/mobile/*` for the two fields (`@jovi/ui` text field, i18n keys)
- `standards/global/encapsulation.md`, `naming.md`, `reuse.md`
- `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
- Earlier specs: `2026-12-15-1700-customer-email` (B124), `2026-12-14-1520-tech-job-screens`,
  `2026-12-14-1620-close-job-screens`, `2026-12-13-2230-create-job`
