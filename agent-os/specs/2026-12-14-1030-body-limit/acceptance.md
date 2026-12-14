# Acceptance: Body size limit on /v1 (B47)

Source: PR 24 review (backlog B47) and `standards/api/http-contract.md` (every error is in the
contract and the one error body). The API takes JSON only; photos go straight to storage (B67),
so a body over 256 KiB is a mistake or an attack, and is refused before any route reads it.
Lines become vitest in `apps/api/src/platform/http/body-limit.test.ts`, `apps/api/src/app.test.ts`
and `packages/shared/src/contract/openapi.test.ts`.

## Limit

- [x] Given a /v1 request whose Content-Length is over 256 KiB, when it arrives, then it gets 413 `body_too_large` in the one error body with a requestId, and the route never runs
- [x] Given a /v1 request with no Content-Length whose streamed body grows over 256 KiB, when it arrives, then it gets 413 `body_too_large` and the route never runs
- [x] Given a /v1 request with a body of exactly 256 KiB, when it arrives, then the route runs as usual
- [x] Given a too-large body with no sign-in token, when it arrives, then it gets 413 before the token is checked (no token work for junk)

## Contract

- [x] Given a route with a body schema, when the OpenAPI is built, then it lists 413 `body_too_large`, and a route without a body does not
- [x] Given the error kinds, when `too_large` is thrown, then the status is 413 and it is an expected (4xx) error whose message is shown

## Permissions

- No new route or data access; the limit runs for every caller alike

## Out of scope

- Upload routes with bigger bodies (photos use signed storage links, B67)
- A limit on `/health` and `/docs` (GET only, no body read)
