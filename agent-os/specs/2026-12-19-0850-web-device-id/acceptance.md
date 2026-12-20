# Acceptance: Web device id (B276)

Sources: B262 spec `../2026-12-18-2330-new-device-login/` (device id: a random UUID one install
makes once and keeps, web in local storage; no id, no alert), B44 phone device id
(`../2026-12-19-0731-phone-password-login/`, acceptance "Device id"), B134 web password log in
(`../2026-12-19-0730-web-password-login/`, "Out of scope": web device id). Tests in
`apps/web/src/features/auth/device-id.test.ts` (stub storage) and
`apps/web/src/features/auth/password-steps.test.ts` (fake API client and adopter).

## Device id

- [ ] Given no id is kept, when the device id is asked for, then a new random UUID is made, kept in `localStorage` under `jovi.device-id` and answered
- [ ] Given an id is kept, when the device id is asked for again, then the same id is answered and no new one is made
- [ ] Given a kept value that is not a UUID, when the device id is asked for, then a new UUID replaces it and is answered
- [ ] Given reading the storage throws, when the device id is asked for, then the answer is null and one warn line is written with the error's name and never the id
- [ ] Given writing the storage throws, when the device id is asked for, then the answer is null (an id that could not be kept is never answered)
- [ ] Given the device id, when it is kept, then nothing is written to `sessionStorage` and the session keys in `localStorage` stay untouched (only `jovi.device-id`)

## Password log in

- [ ] Given a first log in in this browser, when it is sent, then the `logInWithPassword` body carries the kept UUID as `deviceId`
- [ ] Given a later log in in the same browser, when it is sent, then it carries the same `deviceId`
- [ ] Given the device id is null, when the person logs in, then the body has no `deviceId` key and the log in still signs in
- [ ] Given a log out, when the person logs in again in the same browser, then the same `deviceId` is sent

## Permissions

- [ ] Public pre-login route, no caller: no change. The id is no credential and names no person; the API keeps only its HMAC (B262). The session stays tab-only or in the HttpOnly cookie (B97, B118)

## Out of scope

- Log in after forgot password (`confirmPasswordReset` has no `deviceId`; B281,
  `../2026-12-19-1145-reset-device-id/`)
- A "forget this browser" button or clearing the id on log out (answered: keep it, as the phone)
- Device names, device list, log out of other devices; a missing id counting as new (B152)
