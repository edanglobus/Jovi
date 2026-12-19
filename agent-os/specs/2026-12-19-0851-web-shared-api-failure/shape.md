# Shape: Web uses the shared ApiFailure (B279)

## Problem

B44 (#460) moved `ApiFailure` and `valueOrThrow` to `packages/shared/src/contract/api-failure.ts`
(exported from `@jovi/shared`). The web still has its own copy in `apps/web/src/api-failure.ts`,
imported by every feature's `api.ts` and hooks. Two copies drift, and two `ApiFailure` classes
break `instanceof` if a shared query throws one and a web hook checks the other.

## Compare

| Web copy                         | Shared  |
| -------------------------------- | ------- |
| `ApiFailure(code)`, message code | same    |
| `valueOrThrow(result)`           | same    |
| `codeOf(error)`: code or null    | missing |

`codeOf` is generic (mobile has three local copies of it), so it moves to shared next to
`ApiFailure`, exported from `@jovi/shared`. No thin web module is left.

## Fix

1. Add `codeOf` to `packages/shared/src/contract/api-failure.ts`, export it from `index.ts`
   next to `ApiFailure, valueOrThrow`
2. Move the web test to `packages/shared/src/contract/api-failure.test.ts`
3. Web imports `ApiFailure`, `valueOrThrow`, `codeOf` from `@jovi/shared`
   (including `dashboard/api.ts` re-export and the two `.dom.test.tsx` files)
4. Delete `apps/web/src/api-failure.ts` and its test

No API, contract route, database or UI change.

## Out of scope

- Mobile's local `codeOf` copies (board, calendar, settle-ups): own backlog row
