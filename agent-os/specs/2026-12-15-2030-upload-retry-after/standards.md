# Standards for B223

- `api/http-contract.md`: contract first; `startAttachmentUpload` 429 text updated; `pnpm contract`
- `api/modules.md`, `global/encapsulation.md`, `global/reuse.md`: reuse the B178 store in `platform/`; the files module keeps its limits
- `global/errors.md`, `global/logging.md`: one `rate_limited` answer plus `Retry-After`; logs carry the limit name only
- `global/config.md`: the new limit is a named constant in `files/application/limits.ts`
- `database/migrations.md`: one new additive migration `20261215212000_rate_limit_wait.sql`; B178's migration untouched
- `database/rls.md`, `security/permissions.md`: definer function, `search_path = ''`, `jovi_api` only; `business_isolation.sql` lists it
- `security/input-and-data.md`: no file id, user id or key in logs; keys stored only as HMAC
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`: one test per line; store suite on both stores, route, handler and pgTAP tests
