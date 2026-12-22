# Acceptance: a repeated write answers through today's rights (B407)

Each line becomes one test with the same words. "Repeat" is the same request with the same
`Idempotency-Key`. Lines marked (db) run on a real Postgres through the route.

## Platform: once per key

- [x] Given a new key, when `onceAsCaller` runs, then the work runs once, its answer is stored and it says first
- [x] Given a key answered before, when it comes again, then the work does not run, `readAgain` gets the stored answer in the same transaction, and its value is the answer
- [x] Given a key used for another request, when it comes, then it answers `idempotency_key_reused` and neither the work nor `readAgain` runs
- [x] Given work or `readAgain` that throws `Refused`, when it runs, then the refusal is the answer and no answer is stored
- [x] Given the claim refused with 42501, when it runs, then it answers `not_found`; a 42501 from the work or `readAgain` stays 403 `permission_denied`
- [x] Given any other error, when it is thrown, then it goes on unchanged

## Estimates (db)

- [x] Given a tech's create, send and revise on their job, when the job is pulled back from them and each is repeated, then each answers 404 `not_found`, the same as an unknown estimate, with no note
- [x] Given an owner's decide by hand, when their `job.view_all` is taken away live and the job is not theirs, and it is repeated, then it answers 404 `not_found`
- [x] Given a create, send, revise and decide by hand with nothing changed since, when each is repeated, then the answer equals the first and nothing new is saved: no version, no outbox row
- [x] Given a sent estimate approved since, when the send is repeated, then it answers 200 with status approved
- [x] Given a send answer stored without `decidedHow` and `decidedBy`, when it is repeated, then it answers 200 with both null

## Close (db)

- [x] Given a tech's done close whose answer was lost, when it is repeated, then it answers 200 equal to the first answer, with one ledger move
- [x] Given a tech's customer canceled close, when it is repeated, then it answers 200 with the job canceled and the reason
- [x] Given a done close corrected by the owner since, when the tech repeats the close, then it answers 200 with today's money and the ledger does not change
- [x] Given someone who closed another tech's job, when their `job.view_all` is taken away live and it is repeated, then it answers 404 `not_found`, with no address or note
- [x] Given a closer whose `job.close` is taken away live, when it is repeated, then it answers 403 `permission_denied`, the same as for an unknown job
- [x] Given a closer removed from the business after their token was issued, when they repeat or send a new close, then it answers 404 `not_found`
- [x] Given a close stored with no job `number`, when it is repeated, then it answers 200 with the job's number
- [x] Given a done close with `customerEmail`, when it is repeated, then the email is written once

## Correct (db)

- [x] Given an owner's correction, when it is repeated, then it answers 200 equal to the first answer and there is one correction entry
- [x] Given a correction and a second one with another key since, when the first is repeated, then it answers the first `correctionCents` with today's job and money, and writes nothing
- [x] Given a corrector whose `job.change_amount_after_close` is taken away live, when it is repeated, then it answers 403 `permission_denied`
- [x] Given a corrector removed from the business after their token was issued, when they repeat, then it answers 404 `not_found`

## Invoices (db): no change

- [x] Given a tech's create, send, revise and pay, when they come again with the same key after the contact hours, then billTo and note are null; when the job is another tech's, then 404 (test exists, stays green)

## Both versions and erase (db)

- [x] Given a close, a correct and an estimate send, when their stored answers are read, then each still parses as the whole contract answer, so the version before can repeat it
- [x] Given a customer erased after a close, a correct and an estimate send, when each is repeated, then it answers 409 `idempotency_key_reused`, runs nothing and shows no detail

## Permissions (pgTAP)

- [x] Given the tech of a closed job, when `jobs.closed_job` is called, then found; another tech gets `not_found`; a person of business B gets 42501 with business A, and `not_found` with their own business and A's job
- [x] Given a caller without `job.close`, when `jobs.closed_job` is called, then 42501; without `job.change_amount_after_close`, `jobs.corrected_job` raises 42501
- [x] Given an open or deleted job, when `jobs.closed_job` is called, then `not_found`; for an open, canceled or deleted job, `jobs.corrected_job` answers `not_found`
- [x] Given the two functions, when their grants are read, then only `jovi_api` may run them

## Out of scope

- `addJobType`, `closeSettlement`, `createFixRequest`, `handBackJob`, `sendFeedback` (why: `shape.md`)
- Storing only ids in the key, and dropping `jobs.stored_job_number`: a later release, once no old
  version runs
- Showing "it was saved" to a person who lost the right to see the job
- App screens, contract, the 24 hour life of a key, erase answering 409
