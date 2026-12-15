# Standards for B178

- `global/config.md`: two new optional env vars, schema + `.env.example` + Terraform in one PR; errors name the variable only
- `api/http-contract.md`: 429 `rate_limited` becomes a common code added by `errorsOf`; `pnpm contract`
- `api/modules.md`, `global/encapsulation.md`, `global/reuse.md`: one store in `platform/`, modules get it through deps; no module imports another's limiter
- `global/errors.md`, `global/logging.md`: one `rate_limited` answer; logs carry the limit name, never an address or token
- `security/input-and-data.md`: rate limit per user and per IP; keys stored only as HMAC
- `security/secrets.md`: reuses `LIMITS_HMAC_SECRET`, no new secret
- `database/migrations.md`: one new migration, no merged one edited; works on plain Postgres (pg_cron stub)
- `database/rls.md`: global table, RLS on, no policy, no grant; definer function with `search_path = ''`, `jovi_api` only; exceptions list updated
- `infra/terraform.md`: new `var.api` fields with defaults and validations
- `testing/tdd.md`, `testing/test-types.md`: one test per line; unit, route, db (`*.db.test.ts`) and pgTAP tests
