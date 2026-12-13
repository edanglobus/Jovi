# Shape: REST API contract, contract first

## Scope

Edan asked (2026-12-12) to document the API contract and use REST as a standing way of working.
Every route is written down first, as a contract, and CI fails when the code drifts from it.

- `@jovi/shared` holds the contract: one `defineRoute({...})` per route with its method, path,
  access (public, signed in, or one permission), zod schemas for params, query, body and
  response, its status, and its own error codes. The app and the API read the same schemas
- `buildOpenApi(routes)` turns the contract into an OpenAPI 3.1 document. It is committed as
  `apps/api/openapi.yaml`, so every contract change shows up in the PR diff
- `mountRoute(app, route, handler)` in `apps/api/src/platform/http` is the only way to add a
  route: it applies the permission, parses input, checks the `Idempotency-Key` on money routes,
  and parses the response (unknown fields are dropped, a wrong shape is a 500)
- Drift tests (run by `pnpm test` in CI): the committed document equals the built one, and the
  routes the app serves are exactly the contract routes
- Docs viewer: `GET /docs` (Scalar, pinned with an integrity hash) and `GET /openapi.json` (the same document as JSON, for the viewer),
  only when `API_DOCS=on` (set in `.env.example` for local dev, off by default)
- REST conventions in `standards/api/http-contract.md`; the rule "contract first" in the
  `autopilot`, `spec-first`, `implement-spec` and `new-api-module` skills; ADR 0012

## Decisions

- Code-first zod, not a hand-written YAML file: the standard already puts schemas in
  `@jovi/shared`, zod 4 converts to JSON Schema itself (`z.toJSONSchema`), and one source can't
  disagree with itself. "Contract first" means the order of work: contract, then tests, then code
- No new runtime library (no `@hono/zod-openapi`): a 100-line helper on plain Hono and zod is
  enough and keeps Hono upgrades simple
- Access is explicit on every route: `"public"`, `"signed_in"` (any signed-in user, e.g. picking a
  business) or a `PermissionKey`. Public routes live outside `/v1`, everything else inside it
- Existing routes: `GET /health` (public). B04 added no `/v1` route; its 401, 403 and 503 codes
  become the documented auth errors of every `/v1` route
- Money actions (`idempotent: true`) need an `Idempotency-Key` UUID header. Storing keys and
  replaying the first answer needs a table, so the first money route (B16) builds it
- Lists use cursor pages: `?limit=` (1-100, default 25) and `?cursor=`, answer
  `{ items, nextCursor }`

## Out of scope

- The idempotency key store and replay (B16, the first money route)
- A breaking-change diff against `develop` (add when the first app version ships)
- A generated mobile client: the app imports the same zod schemas from `@jovi/shared`
