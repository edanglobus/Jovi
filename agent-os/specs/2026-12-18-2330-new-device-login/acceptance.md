# Acceptance: New device login alert (B262)

Sources: Edan 2026-12-18 (flag a login from a new device, tell the person); backlog B262;
`reference/product-spec.md` 8.6 ("new device login" in the audit log); B229 spec
`../2026-12-18-1645-login-events-log/`; notifications `../2026-12-14-0900-notifications/`,
quiet hours `../2026-12-14-2350-quiet-hours/`. Database lines are pgTAP in
`supabase/tests/new_device_login.sql`; API lines vitest in `sms-codes.routes.test.ts` and `sms-codes.routes.db.test.ts`, contract
lines in `packages/shared/src/contract/identity.test.ts` and `messaging.test.ts`, app lines in
`apps/mobile/src/features/notifications/inbox.test.ts`.

## Contract

- [x] Given the contract, when verifySmsCode's body is read, then it takes an optional deviceId that is a UUID
- [x] Given the contract, when the notification switches are read, then new_device_login is a category with no switch

## Database

- [x] Given audit.login_events, when its columns are read, then device_hmac is there, nullable, and only 64 lower case hex is accepted
- [x] Given anon or authenticated, when they run audit.record_login with a device, then they are refused; jovi_api may run it
- [x] Given a person's first login with a device, when it is recorded, then the row keeps the device hmac and no notice is made
- [x] Given a person whose earlier logins had no device, when they log in with a device, then no notice is made
- [x] Given a person who logged in from device A, when they log in again from device A, then no notice is made
- [x] Given a person who logged in from device A, when they log in from device B, then one new_device_login notice is made for that person, in their first business, with no job, and one NotificationSaved outbox row with no personal data
- [x] Given that person is inside quiet hours, when they log in from a new device, then the notice still queues a push
- [x] Given new_device_login has no switch, when a login from a new device is recorded, then the notice is always made
- [x] Given a login with no device, when it is recorded, then no notice is made (V0, until B152; see shape.md "Decisions for B152")
- [x] Given a person in no business, when they log in from a new device, then the login row is written and no notice is made
- [x] Given another person used device B, when this person logs in from device B for the first time after device A, then the notice is still made (devices are per person)

## API

- [x] Given a right code with a deviceId, when it is posted, then 200 and the login row keeps the device's hmac, never the raw id
- [x] Given a right code with no deviceId, when it is posted, then 200 and the login row has no device
- [x] Given a deviceId that is not a UUID, when it is posted, then 400 validation_failed and no code is spent
- [x] Given a wrong code with a deviceId, when it is posted, then 422 code_invalid and no login row is written
- [x] Given the real database, when a right code with a deviceId is posted, then audit.login_events keeps a 64 hex hmac of it, never the raw id

## Phone app

- [x] Given a new_device_login row, when the center shows it, then its title is "New sign-in on another device" and a tap only marks it read

## Permissions

- [x] Public pre-login route, no caller: no change. The login row and the notice are written only through audit.record_login, granted to jovi_api alone (database lines above). The notice goes only to the person who logged in
