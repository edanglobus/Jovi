# Acceptance: every job notice opens its job on the web (B694)

Each line becomes one test with the same words, but the last, checked by hand. All trace to v0-acceptance F17.
"Its job": a notice with a `jobId` and a `jobTitle`, of the business Jobs shows.

## The row

- [x] Given a notice of each kind that is about a job, and one of a kind this app doesn't know, then its row is a link to `/jobs?job=<id>` of its job
- [x] Given a `job_closed` row is pressed, then Jobs opens with that job's panel, the bell's panel closes and the notice is marked read
- [x] Given a notice with no `jobId`, then its row is no link
- [x] Given an `export_ready` row, then it still has Download and is no link

## A job the person may not open

- [x] Given a notice whose `jobTitle` is null (the job is gone, or no longer theirs to see), then its row is no link
- [x] Given the job is refused or gone after the list was read, when the row is pressed, then Jobs shows "This job didn't open" with Try again over the list
- [x] Given a `job_taken` notice whose job is canceled now, when it is pressed, then the job's panel shows it as canceled

## Permissions

- [x] Given a notice of business B while Jobs shows business A, then its row is no link
      (Since B708 the row of another business is a link to its job there: `2026-12-26-0800-other-business-notices`)
- [x] Given a person who sees every job in A and only takes jobs in B, then a `job_offer` of A is a link and one of B is not

## By hand

- [x] Given the built app, then the first load grows by at most 100 bytes

Out of scope: see `shape.md`.
