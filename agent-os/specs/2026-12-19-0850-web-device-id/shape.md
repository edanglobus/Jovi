# Shape: Web device id (B276)

## Why

B262 tells a person when they log in from a new device, but only when the log in carries a
`deviceId`. The phone sends one since B44 (#460). The owner web (B134, #459) sends none, so a web
log in never gets the notice (#459 "Out of scope"). This gives the web browser its own id.

## Scope (apps/web/src/features/auth only, no API change)

- **Device id** (`device-id.ts`): a random UUID (`crypto.randomUUID()`) this browser makes once
  on the first log in and keeps under the key `jovi.device-id`. Same rules as the phone
  (`apps/mobile/src/features/auth/device-id.ts`): never a hardware id or fingerprint, no
  personal data, never logged
- **Where it lives: `localStorage`** (`device-storage.ts`, reads `globalThis.localStorage` at call
  time, like `tab-storage.ts`), on purpose and only for this value:
  - It must outlive the tab. `sessionStorage` (where the session lives, B97/B118) would make a
    new id in every new tab, and from the person's second id on B262 sends a notice each time:
    noise that trains owners to ignore a security notice
  - The "never `localStorage`" rule (B97, B118, `standards/web/app.md`, `security/secrets.md`)
    guards **session tokens and personal data**: a closed browser on a lost laptop must hold no
    session. The id is neither: it is not a credential (it logs no one in, the API keeps only
    its HMAC, B262) and it names no person. Keeping it on a lost laptop gives nothing
  - A cookie is sent with every request and needs an API change; IndexedDB is async and heavier
    for one string. `localStorage` is the plain fit
- **Sent on password log in**: `logIn` in `password-steps.ts` adds `deviceId` to the
  `logInWithPassword` body (the contract already takes an optional UUID, B44). No id: the key is
  left out, never `null` or `""`
- **Storage blocked or broken** (private mode quotas, a browser that blocks site data, a
  `SecurityError` on reading `localStorage`): the id is null, the log in is sent without
  `deviceId` and works as before. One fixed warn line with the error's name, never the id (as
  the phone). An id that could not be kept is not sent: a fresh id each log in would count as a
  new device every time once the person has a kept one
- **A kept value that is not a UUID** (edited by hand, an old format): replaced with a new UUID
  and sent, since the contract answers `400 validation_failed` for a non-UUID and would block the
  log in
- **Log out keeps the id**: it belongs to the browser, not the person. Two owners sharing one
  browser share the id; B262 counts devices per person, so each still gets their own first and
  new device rules
- **Docs**: `standards/web/app.md` and `apps/web/AGENTS.md` get the one exception (device id in
  `localStorage`; sessions and personal data still never)

## How the API treats it (B262, unchanged)

The API keeps `HMAC-SHA256(secret, "device:<id>")` per login. A person's first login with an id
is not new; a later login with an id they never used sends one `new_device_login` notice. A login
with no id never alerts (V0, until B152). So the web's first log in after this ships adds the
browser silently; a later log in from another browser alerts.

## Out of scope

- **Log in after "forgot password"**: `confirmPasswordReset` takes no `deviceId` in the contract,
  so the reset's log in still sends none (would need an API change; done in B281,
  `../2026-12-19-1145-reset-device-id/`)
- **The phone code log in route** (`verifySmsCode`): the web does not use it in V0 (ADR 0020)
- **Clearing the id** (a "forget this browser" button, clearing on log out): product question,
  answered: keep it, as the phone keeps its id across log outs (B44)
- **Hiding the id from a script on the page**: an XSS script could read it and log in later
  without a notice, but such a script can already act in the tab; the notice is a hint, not a lock
- Device names, a device list, log out of other devices (Login & security, B44)
- A missing id counting as a new device (B262 "Decisions for B152")

## Contract

No change. `POST /auth/password-logins` body `{ name, password, deviceId? }` (UUID), as in B44.
