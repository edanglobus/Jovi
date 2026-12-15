# Acceptance: Job number on every job answer (B185)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B185; B155 spec `specs/2026-12-15-0552-job-number` (`shape.md` "Out of scope"
names these answers and the stored close and correct answers); `reference/product-spec.md` F10
(job number) and `reference/v0-acceptance.md` F10, "Security and permissions".

## Contract

- [ ] Given a job answer without `number`, when it is checked against `jobSchema`, then it is refused
- [ ] Given a job answer with `number` 1000, when it is checked against `jobSchema`, then it is refused (numbers start at 1001)

## Answers

- [ ] Given a `jobs.job_answer` row, when the API reads it with `jobRow`, then the job carries its number
- [ ] Given a tech with their own active job, when they open the work view, then the answer's job carries its number
- [ ] Given a tech, when they move their job on the way, then the answer's job carries its number
- [ ] Given an owner, when they cancel a new job, then the answer's job carries its number
- [ ] Given a tech with an arrived job, when they close it done, then the answer's job carries its number
- [ ] Given an owner and a done job, when they correct its amount, then the answer's job carries its number
- [ ] Given an owner, when they create a job, then the answer's job carries its number (B155 kept; jobs.routes.test.ts)
- [ ] Given an owner, when they edit a job, then the answer's job still carries its number (B155 kept)
- [ ] Given each SQL function that answers a job (move status, cancel, close, correct, work view, send offers, assign, accept, create, edit), when it answers, then its job has the `number` key with the saved number

## Stored answers

- [ ] Given a close answer stored before this change (no `number`), when the same key is sent again, then the answer carries the job's number
- [ ] Given a correct answer stored before this change (no `number`), when the same key is sent again, then the answer carries the job's number
- [ ] Given a close answer stored with `number`, when the same key is sent again, then the same answer comes back

## Permissions

- [ ] Given a tech, when they ask for the work view of another tech's job, then they get 404 and no number
- [ ] Given business A's job and a user of business B, when B moves, cancels, closes or corrects it, then they get 404 and no number

## Out of scope

- Screens showing `#1042` (B186), calendar, My schedule, Excel export, ledger lines
- `getOffer` (own schema). Dispatch route tests (PR #293 owns `modules/dispatch`); the pgTAP
  answer checks and the `jobRow` test cover dispatch answers
