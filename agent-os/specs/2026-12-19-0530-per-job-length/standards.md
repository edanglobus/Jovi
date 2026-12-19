# Standards for B143

- `database/migrations.md`: new migration, never edit a merged one; a new argument is drop and
  create; replaced functions copied from their latest version
- `database/rls.md`: definer functions granted to `jovi_api` only; `business_isolation.sql` list
- `api/http-contract.md`: 400 `validation_failed` path `durationMinutes`; 409 `tech_busy` as B204
- `global/naming.md` and glossary: `duration_minutes` / `durationMinutes`, as on job types;
  "Length" in the UI
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line; pgTAP in `supabase/tests`
- `database/audit-and-delete.md`: new column gets an `audit.columns` row
- `global/constants-and-text.md`: chip lengths a named constant, UI words in the text files
- Learnings 2026-12-14 [db]: lock the job row first, then the tech lock (edit_job order kept)
