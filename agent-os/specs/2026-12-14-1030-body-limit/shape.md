# Shape: Body size limit on /v1 (B47)

- **Where**: `apps/api/src/platform/http/body-limit.ts` wraps Hono's `bodyLimit` with
  `MAX_BODY_BYTES = 256 * 1024` (a platform constant, not env config: the same in every
  environment) and throws `AppError` kind `too_large`, code `body_too_large`, so the one error
  handler writes the body, the requestId and the log
- **Order** in `createApp`: `requestContext`, error handler, then `bodyLimit` on `/v1/*` before
  `auth`, so a junk body costs no token check. Hono checks Content-Length first and counts a
  streamed body as it is read
- **Errors**: new kind `too_large` -> 413 in `platform/errors.ts` (`tooLarge()` helper), listed in
  `standards/global/errors.md`. The contract's `errorsOf` adds 413 `body_too_large` to every
  route with a body; `pnpm contract` regenerates `openapi.yaml`
- **Routes**: none added or changed (no `defineRoute` change)
- **Decision (autopilot, reversible)**: 256 KiB. The biggest V0 body is a close with parts and
  custom fields, a few KiB
