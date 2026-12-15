# API (apps/api)

Hono on Node 22. One Docker image on Cloud Run. Read `agent-os/product/architecture.md` first.

- `src/app.ts` builds the app (tests call `createApp(deps).request()` with fakes), `src/server.ts` starts it
- `src/platform/`: config (only place that reads env), logger, events. No business rules here
- `src/modules/<m>/`: business modules. `index.ts` is the only door. Scaffold with `new-api-module`
- `src/integrations/<kind>/`: port + vendor adapter + fake. Scaffold with `new-integration`
- REST, contract first: define the route in `packages/shared/src/contract/`, run `pnpm contract`
  (writes `openapi.yaml`), then `mountRoute(app, contract, handler)`. It applies the permission
  (a gate over all the caller's businesses), parses input and answer, and hands the handler
  `caller` (`userId`, `businesses`: id -> keys). A handler that touches a record calls
  `assertCan(caller, record.businessId, key)`: the business comes from the record or the create
  body, never the session (ADR 0010). `mountRoute` answers 500 if a handler checks no business,
  unless its contract has `noBusinessCheck: "why"`; a test scans every `*.routes.ts`. Tests fail
  if routes and contract drift. Docs: `/docs` locally
- Database: adapters call `db.asCaller(userId, query => ...)` (`platform/db.ts`): one transaction
  as the caller, as role `jovi_api`, writes only through granted SQL functions (ADR 0014). Tests
  use `createFakeDb`. Never call a vendor port inside `asCaller`/`asSystem`: `createApp` wraps
  every port with `outsideTransaction`, which throws `VendorCallInTransaction` (B175)
- Log with `c.get("logger")` (JSON, has the request id), never `console.*`. Throw `AppError` for
  expected HTTP errors; let unexpected ones bubble to the error handler
- Standards: `@agent-os/standards/global/logging.md`, `@agent-os/standards/global/errors.md`
- Standards: `@agent-os/standards/api/modules.md`, `events.md`, `integrations.md`, `http-contract.md`

Test: `pnpm --filter @jovi/api test`. Against a real Postgres: `TEST_DATABASE_URL=postgres:///postgres?host=/var/run/postgresql pnpm test:db`
(`*.db.test.ts`, helper `src/platform/testing`, test code only, local hosts only). A killed run
leaves `jovi_api_test_*` databases and `jovi_api_login_*` roles; with no run going, drop them with
`psql "$TEST_DATABASE_URL" -Atc "select format('drop database %I with (force);', datname) from pg_database where datname like 'jovi\_api\_test\_%' union all select format('drop role %I;', rolname) from pg_roles where rolname like 'jovi\_api\_login\_%'" | psql "$TEST_DATABASE_URL"`.
Run locally: `pnpm --filter @jovi/api dev`.
Docker: `docker build -f apps/api/Dockerfile .` from the repo root.
