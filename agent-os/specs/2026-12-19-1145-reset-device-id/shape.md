# Shape: Reset log in sends the device id (B281)

## Why

B262 tells a person when they log in from a new device, but only when the log in carries a
`deviceId`. The phone (B44, #460) and the web (B276, #465) send one on password log in. The log in
at the end of "Forgot password" (`confirmPasswordReset`, B132) takes none, so it never alerts
(#465 "Out of scope"). A reset from a strange device is the case the notice matters most for.

## Scope

- **Contract** `POST /auth/password-resets/confirm`: body gains `deviceId` (optional UUID), the
  same schema as `logInWithPassword` and `verifySmsCode`. The three routes now share one
  `deviceIdSchema` in `packages/shared/src/contract/identity.ts` (same words, same OpenAPI)
- **API, same rules as password log in** (`password-logins.ts`): only
  `hmac("device", deviceId)` is kept, never the raw id. One small helper (`deviceHmacOf`) used by
  `logInWithPassword`, `verifySmsCode` and `confirmPasswordReset`, so the hashing lives once
- **Where the row is written**: the reset's login row (`password_reset`) is written inside
  `identity.password_reset_save` (B132, B37), with `device_hmac` null today. A new migration adds
  the overload `identity.password_reset_save(user_id, password_hash, name_hmacs, device_hmac)`
  that calls `audit.record_login(user_id, 'password_reset', device_hmac)`. So the notice rules are
  B262's own (first device not new, no id no alert, one notice per new device, per person,
  advisory lock), not copied. The three-argument door stays, now passing null, for an API still
  running during the rollout. Granted to `jovi_api` only, listed in `business_isolation.sql`
- **Port** `UserLoginStore.savePassword(userId, hash, nameHmacs, deviceHmac: string | null)`;
  the memory store keeps the hmac on its login row like `sms-codes.memory.ts`
- **Order stays**: password rules, then the code, then save (with the login row and maybe the
  notice), then the session. A wrong code or refused password writes no row, sends no notice. A
  non-UUID id is `400 validation_failed` before the handler, so no code try is spent
- **Shared client** `finishPasswordReset` input gains `deviceId: string | null`, like `logIn`
  (`LogInInput`): null leaves the key out, never `null` or `""`
- **Phone**: `use-new-password.ts` sends the same install id as `use-log-in.ts`. One
  `createDeviceId(deviceStorage, randomUUID)` instance in `app-auth.ts`, used by both hooks
- **Web**: `saveNewPassword` takes `options.deviceId?: DeviceId` like `logIn`; `use-log-in.ts`
  makes one `createDeviceId(deviceStorage, ...)` and passes it to both. Storage off: no key
- **Docs**: the B276 spec's "Out of scope" line points here

## Security

- The device id is advisory, never a secret: it logs no one in, proves nothing, and the API keeps
  only its HMAC. It only decides whether the person gets a "new sign-in" hint
- A caller can leave it out (no alert in V0, B262 "Decisions for B152") or replay a known id to
  look familiar. Accepted: the reset still needs the emailed code and ends every other session,
  so the real owner is signed out and notices. The notice is a hint, not a lock
- The raw id is never logged or kept; the push carries ids and the category only (B262)
- A failed session mint after the save keeps the saved password and the login row (B132); a retry
  from the same device is not new, so it sends no second notice

## Out of scope

- A missing id counting as a new device (B152 decision, needs Edan)
- Sign up's login row (`sign_up_account`): a first login has no earlier device, so it can never
  alert; sending the id there only seeds the device list. Own row if wanted
- Device names, a device list, log out of other devices (Login & security, B44)
- Web sign up and the phone code log in (unchanged)

## Contract

`POST /auth/password-resets/confirm`, public. Body `{ name, code, password, deviceId? }`,
`deviceId` a UUID. 200 `{ session }`; 400 `validation_failed` (a device id that is not a UUID);
422 `password_rejected`, `code_invalid`; 429 `rate_limited`; 503 `auth_unavailable`,
`database_busy`. No new error code. Route list unchanged (route exists).
