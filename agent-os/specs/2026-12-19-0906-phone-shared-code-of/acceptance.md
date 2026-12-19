# Acceptance: Phone uses the shared codeOf (B280)

Refactor, no behavior change. Lines state the kept behavior.

## Phone

- [ ] Given the phone source, when it is searched, then no file under `apps/mobile/src` defines its own `codeOf`; board, calendar and settle-ups import it from `@jovi/shared`
- [ ] Given a settle-up export that fails with a non-`ApiFailure` error, when its state is read, then it is still "failed" (`"internal_error"` fallback kept)
- [ ] Given the board, calendar and settle-ups screens, when a query fails, then they show the same error states as before (existing tests pass unchanged)
- [ ] Given the change, when `pnpm boundaries` and `pnpm typecheck` run, then they pass

## Permissions

- No change: no route, access or data change

## Out of scope

- Other phone hooks with inline `instanceof ApiFailure` checks
