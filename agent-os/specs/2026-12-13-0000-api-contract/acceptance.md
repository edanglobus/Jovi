# Acceptance: REST API contract

Each line becomes one test with the same words. Tests are written before code.

## Contract rules

- [x] Given the contract, when it is checked, then every route has a unique id and a unique method and path
- [x] Given the contract, when it is checked, then routes that need sign-in are under /v1 and public routes are not
- [x] Given the contract, when it is checked, then path segments are kebab-case and params are {camelCase}
- [x] Given a route, when it is checked, then every {param} in its path matches its params schema
- [x] Given a money route, when it is checked before the key store exists, then it is refused
- [x] Given a list query, when limit is missing or out of range, then it defaults to 25 and refuses 0 or over 100

## OpenAPI document

- [x] Given the contract, when the document is built, then it is OpenAPI 3.1 with every route, its schemas and its status
- [x] Given a route that needs a permission, when the document is built, then it needs a bearer token and lists 401, 403 and 503 with their codes
- [x] Given a money route, when the document is built, then it requires an Idempotency-Key header
- [x] Given a route with its own error codes, when the document is built, then they are listed under their status

## Drift (CI)

- [x] Given the committed openapi.yaml, when it differs from the contract, then the test fails and says to run pnpm contract
- [x] Given the API app, when its routes are listed, then they are exactly the contract routes

## Mounting a route

- [x] Given wrong params, query or body, when the route is called, then it gets 400 validation_failed with details and the handler does not run
- [x] Given a body that is not JSON, when the route is called, then it gets 400 validation_failed
- [x] Given a caller without the route's permission, when they call it, then they get 403 permission_denied and the handler does not run
- [x] Given a money route, when the Idempotency-Key is missing or not a UUID, then it gets 400 idempotency_key_required
- [x] Given a handler answer with extra fields, when it is sent, then only the contract's fields reach the caller
- [x] Given a handler answer that breaks the contract, when it is sent, then the caller gets 500 internal_error
- [x] Given a route mounted before auth by mistake, when it is called with a token, then it gets 401 not_signed_in
- [x] Given a handler whose own data fails a zod check, when it runs, then the caller gets 500 internal_error, not 400
- [x] Given a 201 or 204 route, when it succeeds, then it answers with that status

## Docs viewer

- [x] Given docs are on, when GET /openapi.json, then it returns the contract document (JSON, for the viewer)
- [x] Given docs are on, when GET /docs, then it returns a viewer page whose script is pinned with an integrity hash
- [x] Given docs are off, when GET /docs or /openapi.json, then it gets 404

## Permissions

- [x] Given a signed-in route, when called without a token, then it gets 401 not_signed_in (covered by mounting + B04 tests)

## Out of scope

- Idempotency key store and replay (B16)
- Breaking-change diff against develop
- Generated mobile client
