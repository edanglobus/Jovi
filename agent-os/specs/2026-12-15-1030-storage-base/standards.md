# Standards for B170

- `api/integrations.md`: Storage only behind the `storage` port, Supabase adapter and a fake; `index.ts` picks by config
- `api/http-contract.md`: contract first; `signed_in` + `assertMember` for the read routes (new named exception); 404 not 403 for rows the caller can't see; `pageOf` lists
- `api/modules.md`, `global/encapsulation.md`: new `files` module, one door; jobs reached only through the `jobs.file_access` door
- `database/migrations.md`: one new migration, reserved version `20261215103200`
- `database/rls.md`, `security/permissions.md`: RLS on, no table grant; live `platform.can` and `my_business_ids` before any Storage call; secret key never for Storage
- `database/audit-and-delete.md`: audit trigger and `audit.columns`; `deleted_at` soft delete; files deleted only through the Storage API (B174)
- `database/money-and-time.md`: times UTC `timestamptz`
- `security/input-and-data.md`, `security/secrets.md`: zod on every input; publishable key in config, signed urls and tokens never logged
- `global/config.md`: new keys only in `platform/config.ts`, with `.env.example`
- `global/errors.md`, `global/logging.md`: `storage_unavailable` 503; vendor errors carry step and status only
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`: one test per acceptance line; pgTAP, integration, module and route tests; tech A vs B, business A vs B
