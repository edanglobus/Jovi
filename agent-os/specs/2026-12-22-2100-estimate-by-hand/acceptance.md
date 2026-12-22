# Acceptance: estimate decided by hand (B385)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B385; Edan on #633 (2026-12-22); parent spec `2026-12-22-1400-estimates`;
product spec 8.6 (deny by default).

## Approve and decline

- [ ] Given a sent estimate of total 46981 on a job with quoted price 30000, when the owner approves it by hand with how phone, then it answers 200 with status approved, decidedAt now, decidedHow phone, decidedBy the owner, and the job's quoted price is 46981
- [ ] Given a sent estimate, when the owner declines it by hand with how in_person, then it is declined with decidedAt, decidedHow in_person and decidedBy, and the job's quoted price does not change
- [ ] Given a draft with lines on a job whose customer has no email, when the owner approves it by hand, then it is approved, sentAt and validUntil are null, and the job's quoted price is its total
- [ ] Given a draft with lines, when the owner declines it by hand, then it is declined with sentAt null, and it can be revised into a new draft
- [ ] Given a draft with no lines, when the owner approves or declines it by hand, then it answers 422 no_lines and it stays a draft
- [ ] Given an estimate past validUntil, when the owner approves it by hand, then it is approved and the job's quoted price is its total
- [ ] Given a replaced estimate, when the owner approves it by hand, then it answers 409 estimate_replaced and nothing changes
- [ ] Given version 1 sent and a version 2 draft, when the owner approves or declines version 2 by hand, then version 1 becomes replaced
- [ ] Given a done or canceled job, when the owner decides its estimate by hand, then it answers 409 job_closed and nothing changes; a deleted job answers 404
- [ ] Given a draft whose total changed after the owner opened it, when the owner approves it with the old totalCents, then it answers 409 total_changed and nothing changes
- [ ] Given a how or a decision outside the lists, or no totalCents, when it is sent, then it answers 400 validation_failed

## Decided once

- [ ] Given an estimate approved by hand, when the owner approves it again with a new key and another how, then it answers 200 with the first decidedAt, decidedHow and decidedBy, and no second event is written
- [ ] Given an estimate the customer approved by the email link, when the owner approves it by hand, then it answers 200 with decidedHow email_link and decidedBy null
- [ ] Given an approved estimate, when the owner declines it by hand, or a declined one is approved by hand, then it answers 409 already_decided and nothing changes
- [ ] Given version 1 approved while a version 2 draft exists, when the owner decides version 2 by hand, then it answers 409 already_decided and the quoted price stays version 1's total
- [ ] Given a decide by hand, when it comes again with the same Idempotency-Key, then it answers the first answer; the same key with another body answers 409 idempotency_key_reused
- [ ] Given an estimate approved by hand, when the email link approves it, then jobs.decide_estimate answers the first decision; when the link declines it, then it answers already_decided
- [ ] Given an approve by hand and a decline by the link at the same moment, when both run, then one is saved, the other answers already_decided, and one event is written

## Frozen after

- [ ] Given a draft approved by hand, when it is edited, sent or revised, then it answers 409 (estimate_frozen, estimate_frozen, estimate_approved) and nothing changes
- [ ] Given a draft approved by hand, when a direct database write changes its lines, rate, note, valid days, total, decided_at, decided_how or decided_by, then the database refuses it
- [ ] Given a draft, when a direct database write moves it to approved with no decided_by, or changes its total or note in the same update, then the database refuses it
- [ ] Given a customer is erased, when an estimate decided by hand without a send is read, then its note is null, its line text is erased and the amounts, decidedHow and decidedBy stay

## Event and records

- [ ] Given an approve or a decline by hand, when it commits, then one EstimateDecided outbox row with payload exactly {estimateId, decision} is written in the same transaction, and no EstimateSent
- [ ] Given a decision by hand, when it is saved, then audit.log has the row with the owner as the actor and the new status, decided_how and decided_by
- [ ] Given a decision by the email link, when it is saved, then decided_how is email_link and decided_by is null
- [ ] Given estimates decided before this change, when the migration runs, then they get decided_how email_link and no decided_by, and undecided ones get neither
- [ ] Given an undecided estimate, when any estimate route answers it, then decidedHow and decidedBy are null
- [ ] Given a send answer stored before this change, when the same Idempotency-Key comes again, then it answers the first answer with decidedHow and decidedBy null
- [ ] Given a job whose estimate was approved by hand, when its invoice is created with no lines, then it copies that estimate's lines, rate and number

## Permissions

- [ ] Given a tech assigned to the job, when they decide its estimate by hand, then they get 403 permission_denied and nothing changes
- [ ] Given a person whose role has only one of job.view_all and job.close, when they decide an estimate by hand, then they get 403 and nothing changes
- [ ] Given an owner whose rights were taken away after their token was issued, when they decide an estimate by hand, then the database refuses it: 403 as a member without the rights, 404 when removed
- [ ] Given an owner of business A, when they decide business B's estimate by hand, naming either business, then they get 404
- [ ] Given roles authenticated, anon and service_role, when they call jobs.decide_estimate_by_hand, then they are refused; only jovi_api may call it, and the shared write helper is granted to no one

## Out of scope

- The button and its "are you sure" step on phone and web (B334)
- Notices to the owner and tech, and the approve page (B333)
- Undoing a decision, or changing an estimate after approval (#633: no)
- A free text note, or a photo or signature as proof of the phone call
- A tech marking their own job's estimate by hand (Edan named only the owner)
