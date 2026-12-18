# Acceptance: Job number per business (B155)

Each line becomes one test with the same words. Tests are written before code.
Sources: issue #150 decision (a) `#1042`, per business from 1001, display only;
`reference/product-spec.md` F10 ("search ... job number"); `reference/v0-acceptance.md` F10 and
"Security and permissions".

## Number

- [ ] Given a business with no jobs, when the first job is created, then its number is 1001, and the next one is 1002
- [ ] Given two businesses, when each creates its first job, then both jobs are number 1001 (unique per business, not global)
- [ ] Given two jobs created in one business at the same moment, when both are saved, then they get two different numbers in a row
- [ ] Given a job inserted twice with the same number in one business, when the second is saved, then the database refuses it (unique per business)
- [ ] Given job 1005 is deleted, when the next job is created, then it is number 1006 (a number is never used again)
- [ ] Given a create sent twice with the same id, when the second answers `existing`, then it answers the same number and the next new job takes the following number
- [ ] Given a saved job, when anyone tries to change its number, then it stays the same
- [ ] Given jobs saved before this change, when the migration runs, then each business's jobs are numbered from 1001 by when they were made

## Answers

- [ ] Given an owner, when they create a job, then the answer's job carries its number
- [ ] Given an owner, when they read the board, then every job row carries its number
- [ ] Given an owner, when they search the job list, then every item carries its number

## Search

- [ ] Given job 1042 in the business, when the owner searches "1042", then job 1042 is found
- [ ] Given job 1042 in the business, when the owner searches "#1042", then job 1042 is found
- [ ] Given jobs 1042 and 10420, when the owner searches "#1042", then only job 1042 is found by number (exact, not "contains")
- [ ] Given a customer whose phone holds "1042", when the owner searches "1042", then that customer's jobs are found too (B24 matches still apply)
- [ ] Given job number search and a status filter, when they run together, then only jobs matching both come back

## Permissions

- [ ] Given business A's job 1042 and business B's job 1042, when a user of A searches "#1042", then they get only A's job
- [ ] Given a tech, when they search the number of another tech's job, then it is not found
- [ ] Given a tech's own job closed 24 hours ago or more, when they search its number, then it is found with customer name and address null (the number is not personal data)

## Out of scope

- Screens showing `#1042` (phone and web), the number on the work view, dispatch answers and on status,
  cancel, close and correct answers, calendar, My schedule, Excel export and ledger lines.
  See `shape.md`
