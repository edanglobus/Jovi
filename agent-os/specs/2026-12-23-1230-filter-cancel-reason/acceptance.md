# Acceptance: jobs list filters by cancel reason (B497)

Each line becomes one test with the same words. Tests are written before code.

## Input

- [ ] Given a body with `cancelKinds` and `canceledFrom` before `canceledTo`, when it is parsed, then it passes for both job lists and both exports
- [ ] Given an unknown or empty `cancelKinds`, when the body is parsed, then it fails (400 `validation_failed`)
- [ ] Given `canceledFrom` equal to or after `canceledTo`, when the body is parsed, then it fails on `canceledTo`

## Filter (`searchJobs` and `searchJobsTable`)

- [ ] Given canceled jobs of every reason, when the list asks for every kind but `made_by_mistake`, then only the job made by mistake is left out, in the rows and the totals
- [ ] Given a reason saved with a note ("Price too high: ..."), when the list asks for `price_too_high`, then the job is in it
- [ ] Given a typed reason and an erased one, when the list asks for `other`, then both are in it
- [ ] Given open and done jobs, when the list asks for any `cancelKinds`, `canceledFrom` or `canceledTo`, then they are not in it
- [ ] Given jobs canceled just before, at the start, inside and at the end of the range, when the list asks for it, then only the start and inside ones match
- [ ] Given a cancel reason and a tech filter, when both are sent, then only jobs matching both are listed
- [ ] Given a month with a mistake in it, when the list asks for the other kinds and that month, then its job count equals `gotAway.jobs` of `getOwnerInsights`
- [ ] Given none of the three fields, when the list is asked, then it answers as before

## Exports

- [ ] Given `cancelKinds` in an export, when the file is built, then it holds exactly the jobs the list shows

## Permissions

- [ ] Given a tech, when they filter by cancel reason, then they get only their own jobs
- [ ] Given a caller from business B, when they filter business A by cancel reason, then they get 404 and no job of A

## Out of scope

- The "See the jobs" link on the web card: it needs new words in `apps/web/src/i18n` and the drill in `apps/web/src/features/jobs`, folders open PRs #808 and #805 touch. A follow-up item
- A cancel reason pick in the Filters drawer or in saved filters, and any phone screen
- Saving the kind with the cancel
