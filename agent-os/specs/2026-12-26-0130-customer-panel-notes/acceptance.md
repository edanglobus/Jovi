# Acceptance: job notes in the web's customer panel (B650)

Each line becomes one test with the same words.

## The row

- [ ] Given a job with notes, when the customer's panel opens, then the notes stand on their own line under "#1042 · Dec 17 · Dani", and the amount and status stay as before
- [ ] Given a job with no notes (null), then its row is as before, with no empty line
- [ ] Given three jobs where two have notes, then each note stands in its own job's row, and the third has none
- [ ] Given notes of two lines, then they show as two lines
- [ ] Given notes of 1,000 characters, one word of them 200 long, then all of it shows, in a row that breaks long words
- [ ] Given notes that look like HTML, then they show as plain text
- [ ] Given "Show more jobs", then the notes of the next page show too, and those of the first page stay
- [ ] Given a job with notes, when its row is pressed, then the job opens as before

## Permissions

- [ ] Given an owner of A who has only `job.view_all`, or only `customer.view`, in B, then the jobs are asked only for A, with `businessId` and `customerId` in the body, and no note is in the page's URL
- [ ] Given the API answers `notes` null on every row (the caller lost `customer.view`), when the jobs are read again, then no note stays

## After a refusal (each of 404 `not_found`, 403 `permission_denied`, 403 `no_business`)

- [ ] Given notes on screen, when the jobs are refused and the next read gets a 500, then no draw since the refusal shows a note
- [ ] Given notes on the first page, when "Show more jobs" is refused and the next read gets a 500, then no job and no note of the first page shows either
- [ ] Given notes on screen, when only the customer's own read is refused and the next one gets a 500, then no draw since shows a note; the job rows may stay
- [ ] Given that read answers again, then the notes show again
- [ ] Given notes on screen, when the jobs get a 500 with no refusal, then the rows stay with their notes, "Couldn't refresh" and Try again

## Out of scope

- The API, the contract, `@jovi/ui`, the phone
- Who may read notes: B580 decided it, a tech gets nothing new
- The quote of an open job in the panel, notes in the customers table, editing notes from this row
