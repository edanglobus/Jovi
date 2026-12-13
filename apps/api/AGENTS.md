# API (apps/api)

Hono on Node 22. One Docker image on Cloud Run. Read `agent-os/product/architecture.md` first.

- `src/app.ts` builds the app (tests call `createApp(deps).request()` with fakes), `src/server.ts` starts it
- `src/platform/`: config (only place that reads env), logger, events. No business rules here
- `src/modules/<m>/`: business modules. `index.ts` is the only door. Scaffold with `new-api-module`
- `src/integrations/<kind>/`: port + vendor adapter + fake. Scaffold with `new-integration`
- REST, contract first: define the route in `packages/shared/src/contract/`, run `pnpm contract`
  (writes `openapi.json`), then `mountRoute(app, contract, handler)`. It applies the permission,
  parses input and answer, and hands the handler `caller` (`userId`, `businessId`, `permissions`).
  Tests fail if routes and contract drift. Docs: `/docs` when running locally
- Log with `c.get("logger")` (JSON, has the request id), never `console.*`. Throw `AppError` for
  expected HTTP errors; let unexpected ones bubble to the error handler
- Standards: `@agent-os/standards/global/logging.md`, `@agent-os/standards/global/errors.md`
- Standards: `@agent-os/standards/api/modules.md`, `events.md`, `integrations.md`, `http-contract.md`

Test: `pnpm --filter @jovi/api test`. Run locally: `pnpm --filter @jovi/api dev`.
Docker: `docker build -f apps/api/Dockerfile .` from the repo root.
