# Shape: web uses one shared `isUuid` from `@jovi/shared` (B292)

Source: backlog row B292, a follow-up from the #493 review (B291): four web files keep their own
copy of the same uuid regex. Refactor only: no product decision, no behaviour change.

Today `apps/web/src` has `const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`
in four places:

- `features/ui/jobs-drill.ts` (drill `tech` and `jobType` search values)
- `features/auth/device-id.ts` (kept device id, else make a new one)
- `features/customers/customers.ts` (`customersSearch`, the `customer` search value)
- `features/setup/setup-steps.ts` (`setupSearch`, the `businessId` search value)

1. **Shared helper**: `packages/shared/src/ids.ts` gets `isUuid(value: string): boolean`, true
   for any 8-4-4-4-12 hex uuid, any version, any case (the same regex as the four copies).
   Exported from the shared door next to `isUuidV7` (`packages/shared/src/index.ts`, the B184
   line). `isUuidV7` stays as it is
2. **Call sites**: the four files import `isUuid` from `@jovi/shared` and drop their local
   `UUID` constant. Each keeps its own `typeof value === "string"` guard. Outputs stay the same
3. **Tests** keep their own regexes (they check shapes, not the helper)

## Decisions (small, reversible, autopilot)

- **Any version, not v7**: device ids and old links may hold v4 ids; the local regexes accept
  any version, so `isUuid` does too. Callers that need v7 keep `isUuidV7`
- **Takes a string**: same shape as `isUuidV7`; callers already check `typeof` first
- **No API, contract or DB change**

## Routes

None.
