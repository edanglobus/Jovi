# V0 Backlog (autopilot order)

The ordered build list for V0. The `autopilot` skill takes the first `ready` item whose
`Needs` are all `done`. Each item is one vertical slice and one PR into `pre-develop`.
Acceptance lines come from `reference/v0-acceptance.md` (approved by Edan, Jovi Lite spec 9.5).

Merge policy: autopilot merges into pre-develop; only Edan merges pre-develop into develop (ADR 0008)

Status: `ready`, `in progress` (open PR), `done` (merged), `blocked` (see Blocked on).

| ID  | Slice                                                                                           | Feature  | Needs                   | Status  | Blocked on                                                          |
| --- | ----------------------------------------------------------------------------------------------- | -------- | ----------------------- | ------- | ------------------------------------------------------------------- |
| B01 | Money split domain: cents, rounding, percent precedence, cash vs card balance direction         | F4       | none                    | done    |                                                                     |
| B02 | Phone to E.164 normalizer in `packages/shared`                                                  | F1       | none                    | done    |                                                                     |
| B03 | DB baseline: businesses, users, memberships, roles, RLS helpers, local test DB harness          | Security | none                    | done    |                                                                     |
| B04 | API auth middleware: verify Supabase JWT, load membership, permission check per route           | Security | B03                     | done    |                                                                     |
| B05 | Business isolation and permission matrix test suite (8.6), grows with each module               | Security | B04                     | done    |                                                                     |
| B06 | Audit log: append-only, `audit.record()` port, personal values as `changed` (ADR 0011)          | Security | B03                     | done    |                                                                     |
| B07 | Owner onboarding API: create business, locksmith trade pack job types, default split            | F18      | B34                     | ready   |                                                                     |
| B08 | Tech invites: create, 7-day expiry, join, reject uninvited                                      | F18      | B07                     | ready   |                                                                     |
| B09 | Customers module: find by phone, past job count, last address                                   | F1, F8   | B02, B34                | ready   |                                                                     |
| B10 | Create job API: required fields, custom fields per job type, open-job warning                   | F1       | B07, B09                | ready   |                                                                     |
| B11 | App shell: phone login (00-login 0.1, 0.4, 0.5), role tabs, API client, tokens wired            | F18      | B04                     | ready   |                                                                     |
| B12 | Create job screen with draft saved on device                                                    | F1       | B10, B11                | ready   |                                                                     |
| B13 | Offer and accept: redacted offer view, atomic first-wins accept, direct assign, disabled tech   | F2       | B10                     | ready   |                                                                     |
| B14 | Status machine: legal order, event row with time/user/GPS, stuck flag after 60 min              | F3       | B13                     | ready   |                                                                     |
| B15 | Tech job screens: offer card, accept, status buttons (3 taps max)                               | F2, F3   | B11, B14                | ready   |                                                                     |
| B16 | Close job API: amount, parts, who paid, method, cancel with reason, ledger moves                | F4       | B01, B06, B14, B32      | ready   |                                                                     |
| B17 | Ledger and balance: append-only (DB-enforced), balance = sum since settlement, owner correction | F5       | B16                     | ready   |                                                                     |
| B18 | Weekly settlement: close week, lock jobs, old settlement read-only                              | F5, F12  | B17                     | ready   |                                                                     |
| B19 | Close job and balance screens (paid-to picker, parts-above-amount confirm)                      | F4, F5   | B15, B18                | ready   |                                                                     |
| B20 | Owner board: Open now, Today, Closed by business time zone, realtime under 5 s                  | F7       | B14, B11                | ready   |                                                                     |
| B21 | Notifications: center, category settings, push port with fake adapter, offer not mutable        | F17      | B13                     | ready   |                                                                     |
| B22 | Unanswered offer alert to owner (job queue)                                                     | F2       | B21                     | ready   |                                                                     |
| B23 | In-app calendar: tech columns, Unassigned, overlap warning, 30-min reminder                     | F11      | B20, B21                | ready   |                                                                     |
| B24 | Search and filters: phone digits, name, street, combined filters, under 1 s over 10k jobs       | F10      | B16                     | ready   |                                                                     |
| B25 | Customer history screen; hide address and phone from tech 24 h after close                      | F8       | B09, B24                | ready   |                                                                     |
| B26 | Monthly analytics: revenue by business time zone, cancel rate, tech sees own only               | F9       | B16                     | ready   |                                                                     |
| B27 | History list and Excel export matching the filtered list                                        | F12      | B24                     | ready   |                                                                     |
| B28 | Offline for techs: local outbox, idempotent close, clear message on accept offline              | F15      | B19                     | ready   |                                                                     |
| B29 | Disable tech revokes sessions within one minute                                                 | Security | B08                     | ready   |                                                                     |
| B30 | Customer SMS: on the way, receipt link, review request (Twilio adapter)                         | F6       | B14                     | blocked | Twilio account and number (Edan)                                    |
| B31 | Real phone login with SMS code on a hosted Supabase project                                     | F18      | B11                     | blocked | Supabase dev project and SMS provider (Edan)                        |
| B32 | Parts above job amount: split the loss by percent (change B01 domain, issue #6)                 | F4       | B01                     | done    |                                                                     |
| B33 | Unique live phone on `identity.users` with a test, before invites find users by phone           | Security | B03                     | done    |                                                                     |
| B34 | Many businesses per person: RLS and permissions by the record's business (ADR 0010)             | Security | B04                     | ready   |                                                                     |
| B35 | Close job API: parts above the amount close only with an explicit confirm flag (F4, from B32)   | F4       | B16                     | ready   |                                                                     |
| B36 | User phone = verified auth phone, remove clears auth phone, neutral invite answer (before B08)  | Security | B33                     | ready   |                                                                     |
| B37 | Password login: email or username + password, lockout, set in Me (spec 2026-12-13-0840-login)   | F18      | B11, B34, B36, B39, B40 | blocked | REST contract PR #24 merged; Edan picks hook or own hash (ADR 0012) |
| B38 | Invite screens: 0.6 new to Jovi, 0.7 Join sheet for a logged-in person (ADR 0010)               | F18      | B08, B11, B34, B36      | ready   |                                                                     |
| B39 | Design: Forgot password and Me > Login & security screens (spec 2026-12-13-0840-login)          | F18      | none                    | ready   |                                                                     |
| B40 | SMS code limits: 5 tries, 5/number/h, 20/IP/h, 500/day + alert, real client IP (fake SMS)       | Security | B04                     | ready   |                                                                     |

Rules for editing this file:

- Autopilot only changes the Status and Blocked on columns of its own item, inside its PR
- A new item found while building goes at the bottom as `ready` with its Needs, never above
  items already listed. Product changes are Edan's call
