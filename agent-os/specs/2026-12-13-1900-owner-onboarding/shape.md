# Shape: Owner onboarding API (B07)

## Scope

F18 (`reference/product-spec.md`): a new owner gives business name, time zone, trade (Trade Pack)
and default tech split (35%), and then sees ready job types from that pack. This slice is the API
and database side. The screens come with B11/B12; tech invites are B08.

## Route

| Method | Path             | Access      | Errors                                                                                                                        |
| ------ | ---------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/v1/businesses` | `signed_in` | 400 `validation_failed` (also a time zone Intl takes but Postgres doesn't), 409 `business_id_taken`, 409 `phone_not_verified` |

- Body: `id` (UUID made on the device, 8.4), `name` (1-80 chars, trimmed), `timeZone` (IANA name),
  `tradePack` (`locksmith`, the only V0 pack), `defaultTechPercent` (whole 0-100, default 35)
- Answer 201: `business` (`id`, `name`, `timeZone`, `defaultTechPercent`) and `jobTypes` (live job
  types of the business: `id`, `key`, `name`, `icon`, `durationMinutes`, price range, `fields`)
- `signed_in`, not a permission: a new owner has no business yet. The caller becomes its owner
- Sending the same `id` again as its owner answers the saved business (safe retry from the
  device); the body is not applied again. Someone else's `id`: 409 `business_id_taken`
- The caller's token gets the new business only on refresh: the app refreshes the session after
  a 201 before the next `/v1` call (token hook, B34)

## Decisions (autopilot, small and reversible)

- **DB access**: the API connects as a limited role `jovi_api` (8.6: "API uses a limited DB user,
  not the service role key"). Each call runs in a transaction that sets `request.jwt.claims` to
  the caller, so `auth.uid()`, the audit log and `platform.can()` see the person. Writes go
  through `security definer` functions that only `jovi_api` may run; `authenticated` and `anon`
  can't (the B05 suite checks it). The migration makes the role `nologin`; infra gives it a login
  and password when a hosted database exists (B31). ADR 0014
- **Driver**: `postgres` (porsager), `prepare: false` for the Supabase transaction pooler
- **Two steps, both idempotent**: `identity.create_business` (business, `owner` and `technician`
  roles, their permissions, the owner membership, and the caller's `identity.users` row from the
  verified auth phone) and `jobs.load_trade_pack` (job types, skips keys the business already
  has). If the second step fails, the device retries with the same id and both finish
- **Roles**: `owner` holds every permission; `technician` holds `job.accept`,
  `job.update_status`, `job.close` (8.6 "own only": the record checks come with B13-B16)
- **Job types live in the `jobs` schema** (`jobs.job_types`), owned by the jobs module. The
  `trade-packs` module and its tables (`trade_packs`, `business_trade_packs`) come when a second
  pack or pack editing arrives; until then the pack is data in
  `packages/shared/src/trade-packs/` (zod-checked by tests), not `packages/trade-packs/*.json`
- **Locksmith pack**: house, car and business lockout, rekey, lock change or install, car key,
  safe opening, other. Durations are starting guesses the owner edits later; price ranges are
  empty (prices are the owner's call). Custom fields: vehicle make, model, year on car jobs;
  number of locks on rekey and lock change
- Two taps with the same id: an advisory lock on the id makes the second answer `existing`
- `phone_not_verified`: also for a removed person (they come back only by restore). The caller's auth user has no verified phone. V0 login is phone + SMS
  code, so this only happens for a broken account

## Out of scope

- Screens (B11, B12), tech invites (B08), editing job types, prices or the business later
- A second pack, mixing packs, the `trade-packs` module and tables
- Business phone and review link (owner settings, later)
- API tests against a real Postgres: the SQL is tested with pgTAP, the TS adapters with a fake
  `sql` (no DB-backed vitest harness yet)
