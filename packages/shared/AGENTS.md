# @jovi/shared

Code used by both the app and the API: zod schemas, API contract types, money and time helpers,
permissions. No React, no Node-only APIs, no I/O.

- `src/contract/`: the API contract (`defineRoute`, `apiRoutes`, `buildOpenApi`). Change it first,
  then `pnpm contract`. Rules: `@agent-os/standards/api/http-contract.md`
- `src/auth/`: sign-in logic both apps use (ADR 0016): the `AuthClient` port and
  `unconfiguredAuthClient`, phone code steps, `createSessionStore`, `businessesFromToken`,
  `canUseOwnerWeb`. No vendor: each app has its own Supabase adapter. Tests use `auth-client.fake.ts`
  `delete-account-steps.ts` and `my-data-steps.ts` (B324): Delete my account and Download my data,
  the same steps on web and phone; a message is a key, the words are each app's
- `src/priced-form.ts` (B562): the typed items, tax and note an estimate and an invoice share, with their check
- `src/estimate-form.ts` (B334): an estimate as typed text, its check into the request body or problem codes by
  field, and `estimateActions`. A new one starts with a rate (B487). For web and phone; it never adds up money
- `src/split.ts` (B474): `splitJob`, the one split rule, and `exampleSplit` for the share screens. Which
  percent counts stays in the API's ledger
- `src/calendar/`: calendar time both apps use (F11): `businessClock`, `placeBlock`, `lanes`,
  `nowLine`, `shiftDay`, `statusLook`, `firstFreeMinute`, `freeSpans`. Days by the business time zone, never the device's
- `src/insights/` (B461): what Insights says on web and phone: `insightTexts` (both `en.ts` spread it), `ownerInsightWords`
  (an answer into titles, rows and sizes; each app gives its translator, money and names) and `runningChart`. Metro ships all
  of this package, so what only the web shows stays in the web
- `src/ids.ts`: `uuidv7` and `isUuidV7` (B184), the one maker of new record ids on the phone; `isUuid` (B292) checks any version, any case.
  Pass `randomBytes` where there is no global crypto (expo-crypto `getRandomBytes`); never
  `Math.random`
- `src/tokens.ts`: re-exports the design tokens of `@jovi/tokens` (B338): `tokens` (v4) and the
  v3 names (`colors`, `space`, `radius`, `textStyles`, `typography`). Never add a value here

- Import only from `@jovi/shared`. Export new things through `src/index.ts`
- Everything here has tests. Money and permission code: every branch tested
- Standards: `@agent-os/standards/database/money-and-time.md`, `@agent-os/standards/global/reuse.md`
