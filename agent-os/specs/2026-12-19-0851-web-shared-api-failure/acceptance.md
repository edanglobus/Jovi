# Acceptance: Web uses the shared ApiFailure (B279)

Refactor, no behavior change. Lines state the kept behavior.

## Shared api failure

- [ ] Given an ok result, when `valueOrThrow` reads it, then its value comes back
- [ ] Given a failed result, when `valueOrThrow` reads it, then it throws an `ApiFailure` whose code and message are the error code
- [ ] Given an `ApiFailure`, when `codeOf` reads it, then its code comes back; given any other error, then null

## Web

- [ ] Given the web source, when it is searched, then `ApiFailure`, `valueOrThrow` and `codeOf` come only from `@jovi/shared` and `apps/web/src/api-failure.ts` is gone
- [ ] Given the web pages, when a query fails, then they show the same error code states as before (existing web tests pass unchanged apart from imports)
- [ ] Given the change, when `pnpm boundaries` and `pnpm typecheck` run, then they pass

## Permissions

- No change: no route, access or data change

## Out of scope

- Mobile's local `codeOf` copies
