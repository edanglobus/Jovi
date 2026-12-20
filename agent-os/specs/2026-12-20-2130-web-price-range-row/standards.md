# Standards for this spec

- `api/http-contract`: contract first, additive field, `pnpm contract` for `openapi.yaml`
- `database/migrations` and `db-migration` skill: new migration, never edit a merged one; definer
  function redefined whole, same grants (`jovi_api` only)
- `database/money-and-time`: cents only, `Cents` in the web words
- `global/encapsulation`, `global/reuse`: range words move down to `features/ui` door; jobs and
  new-job use it; nothing sideways
- `web/app`: pure logic in `share.ts`, words through `t()`
- `security/permissions`: `job.view_all` (API), `team.manage` display only
- `testing/tdd`, `testing/test-types`, `testing/permission-matrix`
