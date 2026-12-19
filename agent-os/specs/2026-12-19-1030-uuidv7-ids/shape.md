# Shape: New ids are UUIDv7 (B184)

## Source

- `reference/product-spec.md` 8 (data rules): "UUIDv7 ids made on the device (offline create,
  time-ordered indexes)"
- `reference/infrastructure.md` (scale review): UUIDv7 is one of the seven gaps now in spec 8
- `product/scale-1000.md` B184: time-ordered ids keep indexes small and allow offline create
- Contract already says it: `createJob.id` "Made on the device (UUIDv7)", `createBusiness.id`
  "Made on the device (UUIDv7)"

## Scope

Every new record id is a UUIDv7 (RFC 9562): 48-bit Unix time in ms, version 7, variant `10`,
the rest random. Ids sort by the time they were made, so new rows land at the right end of the
primary key index instead of on random pages. Old ids stay as they are; every reader and the
contract keep accepting any uuid. No new route, no table, no row changes.

Three places make ids:

1. **`@jovi/shared`** `packages/shared/src/ids.ts` (exported in `index.ts`):
   - `uuidv7(deps?)`: `deps.now` (ms, default `Date.now`) and `deps.randomBytes(n)` (default
     `globalThis.crypto.getRandomValues`). No crypto and no `randomBytes`: throws; never
     `Math.random`. Pure, platform-free
   - `isUuidV7(value)`: true only for a lowercase or uppercase 8-4-4-4-12 uuid with version 7
     and variant `10`
2. **Database**: `platform.uuid_v7()` (Postgres 15/16 has no native one): `sql`, `volatile`,
   `security invoker`, `search_path = ''`; built from `gen_random_uuid()` bytes with the first 6
   bytes replaced by `clock_timestamp()` in ms and the version nibble set to 7 (variant stays
   `10`). Platform revokes execute from public by default, so it is granted to `authenticated`,
   `service_role` and `jovi_api` (every role that inserts rows, directly or through an invoker
   function). It becomes the `DEFAULT` of every `id uuid` column that defaults to
   `gen_random_uuid()` today (34 tables in identity, platform, audit, jobs, customers, dispatch,
   ledger, messaging, analytics)
3. **Phone**: ids for offline create: the new job draft id (`new-job/hooks/use-new-job.ts`) and
   the photo attachment id (`tech-job/hooks/use-save-photo.ts`) come from `uuidv7` with
   `expo-crypto`'s `getRandomBytes` (React Native has no global crypto)

The API makes no record id itself in production: rows take the database default, and
`createJob` / `createBusiness` / `savePhoto` take the device's id. In-memory test repos and
fakes (`*.memory.ts`, `auth-session/fake.ts`) and the place lookup's Google session token are
not record ids and stay `randomUUID`.

## Decisions

- **No counter inside one ms.** Ids made in the same ms are ordered by their random part only.
  RFC 9562 allows it; phones and the API make ids on different clocks, so a strict order across
  them is not possible anyway, and ms order already gives the index win. Keeps the maker pure and
  stateless
- **Explicit `alter table ... alter column id set default` per table**, one migration, so the
  review sees every table. A catalog pgTAP check fails if any `id uuid` default is still
  `gen_random_uuid()` (or a new table adds one), so later tables follow the rule
- **Idempotency keys, device id, session tokens, `login_attempts.try_id`** and the
  `gen_random_uuid()` calls inside function bodies (try ids, audit `record_id` of exports) stay
  random: they are not table record ids, or changing them means replacing functions for no index
  gain
- The contract keeps `z.uuid()` (any version): drafts saved before this change hold v4 ids and
  must still be sent

## Database

- **`20261219234000_uuid_v7.sql`**: `platform.uuid_v7()`, its grants, and the 34
  `alter column id set default platform.uuid_v7()` lines. Sorts after the newest migration on
  pre-develop at merge (rename it if one lands later). Setting a default rewrites no row and
  takes only a short lock (`lock_timeout = '5s'`)
- Not touched: `files.attachments` (id has no default, the phone makes it; open PR #403 changes
  that table) and `identity.erased_members` (no id column; open PR #475 changes its key)

## Contract

No route added or changed.
