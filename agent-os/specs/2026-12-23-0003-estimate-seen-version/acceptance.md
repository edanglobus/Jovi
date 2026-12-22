# Acceptance: an estimate decision checks what the person saw (B417)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B417 (review of #692); parent spec `2026-12-22-1400-estimates` (V0 acceptance)
and `2026-12-22-2100-estimate-by-hand` (B385). All B385 lines still hold.

## What the person saw

- [ ] Given a draft whose line text changed and whose total stayed the same after the owner opened it, when the owner approves or declines it with the old updatedAt, then it answers 409 estimate_changed and nothing changes
- [ ] Given a draft whose lines were replaced by others with the same total after the owner opened it, when the owner approves it with the old updatedAt, then it answers 409 estimate_changed and nothing changes
- [ ] Given a draft whose note or valid days changed after the owner opened it, when the owner approves it with the old updatedAt, then it answers 409 estimate_changed and nothing changes
- [ ] Given a decision refused with estimate_changed, when the owner reads the estimate again and approves it with the new updatedAt and the same Idempotency-Key, then it answers 200 approved
- [ ] Given a draft, sent or expired estimate nobody changed, when the owner approves it with the updatedAt any estimate route answered last, then it answers 200 approved
- [ ] Given a draft whose total also changed, when the owner approves it with the old totalCents and the old updatedAt, then it answers 409 total_changed
- [ ] Given a draft with no lines, a replaced estimate or a closed job, when the owner approves it with an old updatedAt, then it answers no_lines, estimate_replaced or job_closed as before
- [ ] Given a draft whose line text changed, when the owner approves it with no updatedAt and the right totalCents, then it answers 200 approved

## Time precision

- [ ] Given an estimate saved at 10:00:00.123456, when the owner decides it with updatedAt 10:00:00.123Z, then it is decided; at 10:00:00.999999 with 10:00:00.999Z too (cut, never rounded)
- [ ] Given an estimate saved at 10:00:00.123456, when it is decided with updatedAt 10:00:00.122Z or 10:00:00.124Z, then the database answers estimate_changed (a later time is refused too)
- [ ] Given an updatedAt that is not a UTC time with 3 decimals (no decimals, microseconds, an offset, a word, null or year 0000), when it is sent, then it answers 400 validation_failed and nothing changes

## At the same moment

- [ ] Given an edit that keeps the total and an approve with the updatedAt from before it, when both wait on the job's lock and the edit is first, then the edit is saved, the approve answers 409 estimate_changed and no event is written
- [ ] Given the same two, when the approve is first, then it is approved with the lines the owner saw and the edit answers 409 estimate_frozen

## Repeats

- [ ] Given a decide by hand with updatedAt, when it comes again with the same Idempotency-Key and body, then it answers the first answer and one event is written
- [ ] Given an estimate approved by hand, when the owner approves it again with a new key and the updatedAt from before the decision, then it answers 200 with the first decidedAt, decidedHow and decidedBy; a decline answers 409 already_decided
- [ ] Given a decide by hand, when the same Idempotency-Key comes with another updatedAt, then it answers 409 idempotency_key_reused

## Permissions

- [ ] Given a tech assigned to the job, when they decide its estimate with a right or an old updatedAt, then they get 403 permission_denied and nothing changes
- [ ] Given an owner of business A, when they decide business B's estimate with a right or an old updatedAt, then they get 404 both times
- [ ] Given roles authenticated, anon and service_role, when they call the new jobs.decide_estimate_by_hand, then they are refused; only jovi_api may call it, and only one version of the function exists
- [ ] Given the API version from before this change, when it calls jobs.decide_estimate_by_hand with five arguments, then the decision is saved as before

## Out of scope

- The button, the "are you sure" step and what it shows after `estimate_changed` (B334)
- The customer's email link (B333): a sent copy is frozen
- The same check on `editEstimate`, `sendEstimate` and `reviseEstimate`
- A version counter column, or answers with microseconds
