# Shape: New device login alert (B262)

## Why

Product spec 8.6 lists "new device login" in the audit log, and Edan said yes (2026-12-18) to
flagging a login from a new device and telling the person. B229 left it out: the API got no
device id. Keep it simple and safe.

## Scope

- **Device id**: a random id one install of the app (phone or web) makes once and keeps (a UUID,
  no hardware id, no personal data). Sent, optionally, as `deviceId` with the code check
- **Contract** `POST /auth/sms-codes/verify`: body gains `deviceId` (optional UUID). Answer and
  errors stay the same. A wrong code with a device id is still `code_invalid`
- **Login log**: `audit.login_events` gains `device_hmac` (nullable, 64 lower case hex). The API
  keeps only `HMAC-SHA256(LIMITS_HMAC_SECRET, "device:<id>")`, never the raw id. Additive
  migrations: column, named check `not valid`, validate in its own file
- **Write door**: `audit.record_login(user_id, method, device_hmac)` (new overload, granted only to
  `jovi_api`; the B229 two-argument one stays for a running older API). One person's logins run
  one at a time (advisory lock), so two logins from one new device send one notice
- **New device**: the login has a device hmac, the person has an earlier login with a device
  hmac, and none of those match. The first login with a device is not new (first-ever login, and
  people whose earlier logins had no device). No device id: no alert
- **Notice**: category `new_device_login`, one row, to the person, in the first business they
  are an active member of (oldest membership; the center lists every business, so one row, not
  one per business). No job. A person in no business gets no notice (the login row is still
  written). Always on: no switch, not in the settings list. Quiet hours ignored (security): it
  always queues a push (`NotificationSaved` outbox row in the login's transaction). The push
  carries ids and the category only; the app picks the words, so no personal data in the push
- **Phone app**: one i18n key for the center row, "New sign-in on another device". A tap only
  marks it read (no job)

## Out of scope

- **Clients sending the id.** The phone and web still log in with Supabase phone OTP; they
  reach this route only with B152 (blocked). B152's API adapter must make and keep the id
  (phone: `expo-secure-store`; web: local storage) and send it as `deviceId`
- **A login with no device id never alerts**, so a caller who leaves it out is never flagged.
  Kept on purpose (Edan's brief: missing id, no alert) while no client sends it; once B152 ships
  and every client sends one, a missing id could count as a new device (question for Edan)
- Telling the owner; a device list screen; signing out other devices (Login & security, B44)
- Device names or models, location or address in the notice
- Notices for the dev-only login shortcut (it does not mint through this route)
- A per-user index on `(user_id, device_hmac)`: logins per person are few at pilot size

## Contract

`POST /auth/sms-codes/verify`, public. Body `{ phone, code, deviceId? }`, `deviceId` a UUID.
200 `{ session }`; 400 `validation_failed` (a device id that is not a UUID); 422 `code_invalid`;
429 `rate_limited`; 503 `auth_unavailable`, `database_busy`. No new error code.

## Decisions for B152 (2026-12-18, coordinator defaults)

- Once the phone and web apps send a device id (B152), a login **without** one counts as a new
  device and sends the notice.
- V0 tells only the person who logged in. The owner is not told about a tech's new device login.
