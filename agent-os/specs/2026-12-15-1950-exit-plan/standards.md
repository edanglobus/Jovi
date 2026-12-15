# Standards for B181

- `database/migrations.md`: the check reads migrations only, never edits a merged one
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words; script
  tests run in `pnpm test:scripts` like `scripts/restore-check.test.mjs`
- `global/reuse.md`: reuse `scripts/db/supabase-stub.sql` and `scripts/db-smoke.mjs` helpers,
  don't copy them
- `global/folder-structure.md`: tooling in `scripts/`, DB harness files in `scripts/db/`
- `security/secrets.md`: the CI job has no secret; output holds names and file names only
- `global/comments.md`, `global/naming.md`: short comments that say why, simple words
