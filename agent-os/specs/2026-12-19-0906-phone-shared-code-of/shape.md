# Shape: Phone uses the shared codeOf (B280)

## Problem

B279 (#466) moved `codeOf` into `packages/shared/src/contract/api-failure.ts` (exported from
`@jovi/shared`). The phone still has three local copies in its hooks. Copies drift.

## Compare

| Local copy                          | Behavior                                                                  | Shared  |
| ----------------------------------- | ------------------------------------------------------------------------- | ------- |
| `board/hooks/use-board.ts`          | `ApiFailure` -> code, else null                                           | same    |
| `calendar/hooks/use-calendar.ts`    | `ApiFailure` -> code, else null                                           | same    |
| `settle-ups/hooks/use-settle-up.ts` | no error -> null; `ApiFailure` -> code; other error -> `"internal_error"` | differs |

The settle-up copy differs on purpose: a non-`ApiFailure` throw during export (file write or
share sheet) must still show "failed", and `settleUpExportState` reads `errorCode === null` as
idle. Kept at the call site: `run.error ? (codeOf(run.error) ?? "internal_error") : null`.

## Fix

1. Board and calendar hooks import `codeOf` from `@jovi/shared`; delete the local copies
2. `use-settle-up.ts` imports `codeOf` and keeps the `"internal_error"` fallback inline; its
   detail state's inline `instanceof ApiFailure ? code : null` uses `codeOf` too (same behavior)
3. File guard test: no file under `apps/mobile/src` defines its own `codeOf`
4. `apps/mobile/AGENTS.md`: name `codeOf` next to `valueOrThrow` as coming from `@jovi/shared`

No API, contract route, database or UI change.

## Out of scope

- Other phone hooks that inline `error instanceof ApiFailure ? error.code : null`: own row if wanted
