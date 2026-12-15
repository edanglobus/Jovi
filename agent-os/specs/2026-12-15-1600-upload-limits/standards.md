# Standards for B202

- `api/http-contract.md`: contract first; 429 errors listed on `startAttachmentUpload`
- `api/modules.md`, `global/encapsulation.md`: limits stay in the `files` module; reuse `platform/rate-limit.ts`
- `global/errors.md`, `global/logging.md`: `rate_limited` and `too_many_pending_files` (429); log the limit name only
- `global/config.md`: limits are named constants in one file, not literals in handlers or SQL
- `database/migrations.md`: one new migration `20261215174100_files_upload_limits.sql`, B170's migration untouched
- `database/rls.md`, `security/permissions.md`: definer function, `search_path = ''`, `jovi_api` only; rights checked before the cap
- `security/input-and-data.md`: no file id, path, link or token in logs or errors
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`: one test per line; pgTAP, route and db tests; tech A vs B, business A vs B
