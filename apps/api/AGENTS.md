# API (apps/api)

Hono on Node 22. One Docker image on Cloud Run. Read `agent-os/product/architecture.md` first.

- `src/app.ts` builds the app (tests call `createApp(deps).request()` with fakes), `src/server.ts` starts it
- `src/platform/`: config (only place that reads env), logger, events. No business rules here
- `src/modules/<m>/`: business modules. `index.ts` is the only door. Scaffold with `new-api-module`
- `src/integrations/<kind>/`: port + vendor adapter + fake. Scaffold with `new-integration`
- Routes under `/v1`, validated with zod schemas from `@jovi/shared`. `auth` runs on all of `/v1`;
  each route adds `requirePermission("job.close")` (keys: `PermissionKey` in `@jovi/shared`; a
  gate over all the caller's businesses). `c.get("caller")` has `userId` and `businesses` (id ->
  keys). A handler that touches a record calls `assertCan(caller, record.businessId, key)`: the
  business comes from the record or the create body, never the session (ADR 0010)
- Log with `c.get("logger")` (JSON, has the request id), never `console.*`. Throw `AppError` for
  expected HTTP errors; let unexpected ones bubble to the error handler
- Standards: `@agent-os/standards/global/logging.md`, `@agent-os/standards/global/errors.md`
- Standards: `@agent-os/standards/api/modules.md`, `events.md`, `integrations.md`, `http-contract.md`

Test: `pnpm --filter @jovi/api test`. Run locally: `pnpm --filter @jovi/api dev`.
Docker: `docker build -f apps/api/Dockerfile .` from the repo root.
