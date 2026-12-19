# Acceptance: Reset log in sends the device id (B281)

Sources: B262 spec `../2026-12-18-2330-new-device-login/` (device id from clients, only its HMAC
kept, no id no alert, new-device rules in `audit.record_login`), B276 `../2026-12-19-0850-web-device-id/`
("Out of scope": log in after forgot password), B44 `../2026-12-19-0731-phone-password-login/`
("Device id"), B132 `../2026-12-15-0510-login-without-sms/` (reset flow). Tests: contract
`identity.test.ts`, API `email-codes` route tests (memory and `.db.test.ts`),
`supabase/tests/password_login.sql`, shared `email-login.test.ts`, web `password-steps.test.ts`,
phone `email-login.test.ts`.

## Contract

- [x] Given the contract, when confirmPasswordReset's body is read, then it takes an optional deviceId that is a UUID
- [x] Given the contract, when the deviceId of confirmPasswordReset, logInWithPassword and verifySmsCode is read, then all three are the same schema

## API

- [x] Given a right code and an allowed password with a deviceId, when it is posted, then 200 and the password_reset login row keeps the device's hmac, never the raw id
- [x] Given a right code with no deviceId, when it is posted, then 200 and the login row has no device
- [x] Given a deviceId that is not a UUID, when it is posted, then 400 validation_failed, no code try is spent and the password is not changed
- [x] Given a wrong code with a deviceId, when it is posted, then 422 code_invalid and no login row is written
- [x] Given a refused password with a deviceId, when it is posted, then 422 password_rejected and no login row is written
- [x] Given a person who logged in from device A, when they reset from device A, then no notice is made
- [x] Given a person who logged in from device A, when they reset from device B, then one new_device_login notice is made for that person
- [x] Given a person whose earlier logins had no device, when they reset with a device, then no notice is made
- [x] Given the same deviceId, when it is posted to logInWithPassword and to confirmPasswordReset, then both login rows keep the same hmac

## Database

- [x] Given the real database, when a right reset with a deviceId is posted, then audit.login_events keeps a 64 hex hmac of it with method password_reset
- [x] Given anon or authenticated, when they run identity.password_reset_save with a device hmac, then they are refused; jovi_api may run it
- [x] Given the three-argument identity.password_reset_save, when it runs, then the password is saved and the login row has no device

## Clients

- [x] Given finishPasswordReset with a deviceId, when it is sent, then the confirmPasswordReset body carries it
- [x] Given finishPasswordReset with a null deviceId, when it is sent, then the body has no deviceId key and the reset still signs in
- [x] Given the web browser's kept id, when the person saves a new password, then the body carries the same deviceId its password log in sends
- [x] Given the web device id is null, when the person saves a new password, then the body has no deviceId key
- [x] Given the phone's kept id, when the person saves a new password, then the body carries the same deviceId its password log in sends
- [x] Given the phone's device storage fails, when the person saves a new password, then it is sent without a deviceId and still signs in

## Permissions

- [x] Public pre-login route, no caller: no change. The code and limits guard it. The login row and notice are written only through `identity.password_reset_save` and `audit.record_login`, granted to `jovi_api` alone. The notice goes only to the person whose password was reset

## Out of scope

- A missing id counting as a new device (B152); sign up sending an id; device list and names
