# Acceptance: Get started checklist API (B329)

Source: backlog B329 (Edan 2026-12-22), product-spec F18, F4, F5 and section 6 owner flow,
design `design/v4/v0-release` get-started (see `shape.md`). Steps in order: `job_types_and_split`,
`invite_tech`, `create_job`, `close_job`, `settle_up`.

## Read the checklist

- [ ] Given a business just created by signup (trade pack job types, default split), when the owner reads get started, then all 5 steps are in order and not done, `doneCount` 0, `allDone` false, `hidden` false, `show` true
- [ ] Given the job types and split loaded at signup, when the owner reads get started, then `job_types_and_split` is not done (signup itself does not count)
- [ ] Given the owner edits a job type, adds one, archives one or sets a job type's tech percent after signup, when they read get started, then `job_types_and_split` is done
- [ ] Given the owner changes the business default split or a tech's percent after signup, when they read get started, then `job_types_and_split` is done
- [ ] Given the owner made an invite, when they read get started, then `invite_tech` is done, also after the invite expired, was used or was replaced
- [ ] Given a job was created, when the owner reads get started, then `create_job` is done, also after it was canceled or deleted
- [ ] Given a job was closed as done, when the owner reads get started, then `close_job` is done; a job only canceled leaves it not done
- [ ] Given a settle-up was closed for a tech, when the owner reads get started, then `settle_up` is done
- [ ] Given 2 steps are done, when the owner reads get started, then `doneCount` is 2 and `show` is true
- [ ] Given all 5 steps are done, when the owner reads get started, then `doneCount` is 5, `allDone` true and `show` false
- [ ] Given business B has jobs, invites and settle-ups, when the owner of business A (none) reads A's get started, then no step of A is done

## Hide

- [ ] Given the card shows, when the owner hides it, then the answer is 200 with `hidden` true and `show` false, and the steps unchanged
- [ ] Given the owner hid it, when anyone with `business.manage` reads get started later, then `hidden` is true (kept for the business)
- [ ] Given it is hidden, when the owner hides it again, then the answer is the same 200, the first hide time is kept and no second audit row is written
- [ ] Given the owner hides it, when it saves, then the audit log has one row for `analytics.get_started` with the owner as actor
- [ ] Given it is hidden, when more steps get done, then the steps still read from data (hidden only changes `show`)

## Errors

- [ ] Given `businessId` is missing or not a UUID, when the owner reads or hides, then the answer is 400 `validation_failed` and nothing is saved

## Permissions

- [ ] Given a tech or dispatcher of business A (no `business.manage`), when they read or hide A's get started, then they get 403 `permission_denied` and nothing is saved
- [ ] Given the owner lost `business.manage` after the token was issued, when they read or hide, then they get 403 (checked live)
- [ ] Given the owner of business B, when they read or hide business A's get started, then they get 404 `not_found` and A is not hidden
- [ ] Given the database (RLS, no grants), when a member of any business selects or writes `analytics.get_started` directly, then they see and change nothing
- [ ] Given a member of business B, when they call `identity.get_started_signals`, `jobs.get_started_signals` or `ledger.get_started_signals` for business A directly, then they are refused

## Out of scope

- The phone and web cards, step texts, "about 5 minutes", Start buttons and which screen each step opens (B330)
- Show again after Hide (no design has it). Not in V0 (default kept, #625)
- Ticking a step by hand, or counting a step as done when the owner only opens the Job types screen without saving. "Checked" is a save (default kept, #625), or since B471 Continue in setup (`../2026-12-23-0043-trade-packs`)
- A tech's own first-run steps (F18: login, notification and location consent, intro slides)
- Hiding per person: Hide is per business; a second owner or manager sees the same state. Per business stays (default kept, #625)
- Notifications or reminders about steps left
