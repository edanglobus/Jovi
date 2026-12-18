# Standards for this spec

- `standards/database/migrations.md` (indexes in their own file, column then functions),
  `standards/database/rls.md`, `standards/database/audit-and-delete.md` (soft delete, audit)
- `standards/security/permissions.md` (definer functions granted to `jovi_api` only),
  `standards/security/secrets.md` (secret key never logged), `standards/global/logging.md`
  (counts, no paths)
- `standards/global/reuse.md` (queue `queueHandler`, storage port errors),
  `standards/global/folder-structure.md`, integrations: port plus fake (`new-integration` skill)
- `standards/testing/tdd.md`, `standards/testing/permission-matrix.md`
- `supabase/AGENTS.md` (pg_cron, stub), scale-1000.md "Rules the rows share"
