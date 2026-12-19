# Shape: Owner web makes new record ids with `uuidv7` (B287)

## Source

- `reference/product-spec.md` 8 (data rules): "UUIDv7 ids made on the device (offline create,
  time-ordered indexes)"
- Contract: `createJob.id` and `createBusiness.id` say "Made on the device (UUIDv7)"
- B184 (spec `2026-12-19-1030-uuidv7-ids`) did the API, database and phone and left the web
  ids to this row (its Out of scope). `uuidv7` lives in `packages/shared/src/ids.ts`, exported
  from `@jovi/shared`

## Scope

Only ids of new rows the API stores, made by the web:

1. **New job drawer** (`apps/web/src/features/new-job/hooks/use-new-job.ts`): a new draft's job
   id (sent as `createJob.id`) comes from `uuidv7()`. A draft saved in the tab before this change
   keeps its v4 id (the contract takes any uuid)
2. **Setup step 1** (`apps/web/src/features/setup/hooks/use-set-up.ts`): the business id made
   once per page visit (sent as `createBusiness.id`) comes from `uuidv7()`

The browser has `globalThis.crypto.getRandomValues`, so the web calls `uuidv7()` with no deps
(the phone passes `expo-crypto`'s `getRandomBytes` because React Native has none). No new route,
no contract change, no table, no migration.

## Decisions

- **Split `newId` in `use-new-job.ts`**: the same helper makes the place lookup's session token
  today. The job id moves to `uuidv7()`; the session token stays `crypto.randomUUID()` (B184:
  Google session tokens are not record ids)
- No pure `startDraft` helper like the phone's: the web line is one call in a hook, tested
  through the drawer's DOM tests (same place the draft lines are tested today)

## Not record ids (stay `crypto.randomUUID()`)

- Setup step 2 row key (`use-setup-job-types.ts` `newRow(newId)`): a React key for a typed row,
  never sent. `addJobType` takes no id; the database default (already `platform.uuid_v7()`)
  makes it
- Idempotency keys: `web-api.ts` and `web-session.ts` `newId` (client Idempotency-Key), settle
  key (`money/hooks/use-settle.ts`), correction key (`jobs/hooks/use-correction.ts`)
- Device id (`auth/hooks/use-log-in.ts`), place lookup session token (`use-new-job.ts`)

B184 keeps all of these random: not table record ids, no index gain. The phone does the same
(`expo-crypto` `randomUUID` for keys, device id and session token).

## Contract

No route added or changed.
