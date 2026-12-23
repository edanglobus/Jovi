# Acceptance: web uses one shared `isUuid` from `@jovi/shared` (B292)

Each line becomes one test with the same words. Tests are written before code.

## Shared `isUuid`

- [ ] Given a lowercase v7 uuid, a v4 uuid and an uppercase uuid, when `isUuid` checks each, then it is true
- [ ] Given an empty string, a uuid with no dashes, one with a non-hex letter, one with an extra character, or one with spaces around it, when `isUuid` checks each, then it is false
- [ ] Given a v4 uuid, when `isUuid` and `isUuidV7` check it, then `isUuid` is true and `isUuidV7` stays false
- [ ] Given the shared door, when `isUuid` is imported from `@jovi/shared`, then it is the function from `ids.ts`

## Web call sites keep the same behaviour

- [ ] Given a jobs drill search with an uppercase v4 uuid as `tech`, when `jobsDrillSearch` reads it, then the drill keeps it; given `tech` "not-a-uuid", then the drill is null
- [ ] Given a kept device id that is an uppercase v4 uuid, when the device id is asked for, then the kept id comes back and no new one is made; given a kept value "edited", then a new id is made and kept
- [ ] Given a customers search with an uppercase v4 uuid as `customer`, when `customersSearch` reads it, then it keeps it; given "not-a-uuid", then `customer` is dropped
- [ ] Given a setup search with an uppercase v4 uuid as `businessId`, when `setupSearch` reads it, then it keeps it in lower case, as the token has it (B322); given "not-a-uuid" or a number, then `businessId` is dropped

## No copies left

- [ ] Given the non-test `.ts` and `.tsx` files in `apps/web/src`, when they are searched for an 8-4-4-4-12 uuid regex, then none is found

## Permissions

- No permission change: these checks only shape search values and the device id; the API still checks every call

## Out of scope

- Uuid regexes in test files and in `apps/api` or `apps/mobile`
- Changing `isUuidV7` or which id version the API accepts
