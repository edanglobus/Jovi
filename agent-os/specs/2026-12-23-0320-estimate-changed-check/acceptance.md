# Acceptance: editing and sending an estimate check what the person saw (B486)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B486 (review of #734); parent specs `2026-12-22-1400-estimates` (V0 acceptance)
and `2026-12-23-0003-estimate-seen-version` (B417). All their lines still hold.

## What the person saw

- [x] Given a draft another person saved after the owner opened it, when the owner edits it with the old updatedAt, then it answers 409 estimate_changed and the other person's lines, note and totals stay
- [x] Given a draft another person saved after the owner opened it, when the owner sends it with the old updatedAt, then it answers 409 estimate_changed, it stays a draft and no EstimateSent is written
- [x] Given a draft nobody else changed, when it is edited, edited again and sent, each with the updatedAt of the answer before, then each answers 200
- [x] Given a draft another person saved, when the owner edits or sends it with no updatedAt, then it answers 200 as before
- [x] Given an old updatedAt, when a closed job's, a sent or an approved estimate is edited or sent, then it answers job_closed, estimate_frozen or estimate_approved as before; a send of a draft with no lines answers no_lines
- [x] Given an old updatedAt, when an edit is also over the highest total, or a send has no customer email, then it answers 409 estimate_changed
- [x] Given an updatedAt that is not a UTC time with 3 decimals, when an edit or a send holds it, then it answers 400 validation_failed and nothing changes
- [x] Given an estimate saved at 10:00:00.123456, when it is edited or sent with updatedAt 10:00:00.123Z, then it is saved; with 10:00:00.122Z or 10:00:00.124Z the database answers estimate_changed

## At the same moment

- [x] Given two edits with the same updatedAt, when both wait on the job's lock, then the first is saved and the second answers 409 estimate_changed
- [x] Given an edit and a send with the same updatedAt, when both wait on the job's lock and the edit is first, then the send answers 409 estimate_changed; when the send is first, the edit answers 409 estimate_frozen

## Repeats

- [x] Given a send with updatedAt, when it comes again with the same Idempotency-Key and body, then it answers 200 with the sent estimate and one EstimateSent is written
- [x] Given a send with updatedAt that landed, when the same Idempotency-Key comes with another updatedAt, then it answers 409 idempotency_key_reused
- [x] Given a send refused with estimate_changed, when it comes with the new updatedAt and the same Idempotency-Key, then it answers 200 sent
- [x] Given an edit that landed, when the same edit comes again with the updatedAt from before it, then it answers 409 estimate_changed and the saved estimate stays as it was

## Permissions

- [x] Given a tech assigned to the job, when they edit or send its estimate with the right updatedAt, then it works; with an old one they get 409 estimate_changed
- [x] Given a tech not assigned to the job, or an owner of another business, when they edit or send the estimate with a right or an old updatedAt, then they get 404 both times
- [x] Given roles authenticated, anon and service_role, when they call the new jobs.edit_estimate or jobs.send_estimate, then they are refused; only jovi_api may call them, and only one version of each exists
- [x] Given the API version from before this change, when it calls jobs.edit_estimate with three arguments or jobs.send_estimate with two, then it saves as before

## Web estimate page

- [x] Given a draft with typed changes, when it is saved, then editEstimate holds the updatedAt of the estimate the text started from; the next save holds the updatedAt that save answered
- [x] Given the check to mark it as sent is confirmed, when it is sent, then sendEstimate holds the updatedAt of the estimate that the check showed
- [x] Given another person saves between the page's own read and its write, when a save answers 409 estimate_changed, then the typed text stays, a banner says it changed since it was opened, and Show the saved one loads it
- [x] Given the same, when a send answers 409 estimate_changed, then the check closes, the estimate is read again and a banner says it changed; nothing is sent by itself
- [x] Given a save that landed and whose answer got lost, when the owner presses Try again, then it counts as saved and no banner says it changed
- [x] Given a save whose answer got lost and that lands after Try again read the estimate, when Try again is refused with estimate_changed, then it counts as saved and no banner says it changed
- [x] Given a send that failed with no answer and a draft saved since, when it is sent again from a new check, then it has a new Idempotency-Key; Confirm again in the same check uses the same key

## Out of scope

- `updatedAt` as a required field (B498)
- `reviseEstimate`: it copies a frozen version
- The phone's estimate screens (B334 part 2): they send `updatedAt` from the start
- An Idempotency-Key on `editEstimate`; merging two people's edits
