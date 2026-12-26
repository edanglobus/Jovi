# Acceptance: a refused job panel keeps nothing (B733), small finds (B699)

Each line becomes one test with the same words. A test of a refusal runs all three codes. Lines marked (guard) hold today.
All trace to v0-acceptance "Security and permissions", F10 (search) and F17 (a notice opens its job).

## The panel after a refusal (B733)

- [x] Given an open job, when a new read of its detail is refused, then its type, number, status, time, tech and amount leave the panel with the customer, and it says "This job didn't open" with Try again
- [x] Given that panel, when the next read gets a 500, then none of them comes back, also while it is asked
- [x] Given that panel, when Try again reads the job, then all of it shows again
- [x] Given the detail gets a 500 with no refusal, then the head stays as it was (guard)
- [x] Given Correct the amount is open with a typed amount, when the detail is refused, then the form and the saved amounts go, and the typed amount is there once the job is read again
- [x] Given a correction's parts check is open, when the detail is refused, then the check goes
- [x] Given Resend to is open, when the detail is refused, then the list, its techs and its title go
- [x] Given the Tech busy check is open, when the detail is refused, then the check goes
- [x] Given Cancel this job? is open on a job with a tech, when the detail is refused, then the check goes, with the tech's name
- [x] Given the full size photo is open, when the detail is refused, then it goes
- [x] Given Close the job is open with a typed amount, when the detail is refused, then the typed amount stays and Back doesn't name the job
- [x] Given a job open from Calendar, Today, a customer or a tech, when its detail is refused, then the panel says the same and nothing of the job
- [x] Given a check (Tech busy, Cancel this job?, a correction's parts check, the full size photo, Edit job's Tech busy) is open, when the detail is refused and Try again reads the job, then the check doesn't come back
- [x] Given an assign on its way, when the job is refused, then told the tech is busy, and read again, then no check opens
- [x] Given Edit job is open, when the detail is refused, then the form goes with all it says of the job (guard)
- [x] Given a job pressed on Calendar or Today whose row isn't read yet, when its detail is refused, then the panel says the same and doesn't name the customer; Try again reads the job
- [x] Given a job pressed there, when the read of its row is refused before its detail came, then the panel doesn't name the customer

## A linked job (B699)

- [x] Given a job of the page's own business opened by its link and not in the list, when a new read of it is refused, then nothing of it stays in the panel and the list still shows
- [x] Given the search for its number also finds other jobs, when the link opens, then the panel shows the linked job (guard)
- [x] Given the linked job is not among the first 100 rows its number finds, then the next page is asked and its panel opens
- [x] Given a job pressed on Today is not among the first 100 rows its number finds, then the next page is asked and its panel opens
- [x] Given no page has the job, then Jobs says "This job didn't open" with Try again, and no page is asked twice
- [x] Given the linked job is not on the first 10 pages its number finds, then no more are asked and Jobs says "This job didn't open"
- [x] Given a job pressed on Today and its first page on its way, when the panel is closed, then no next page is asked

## An email typed by the office (B699)

pgTAP, `supabase/tests/customer_email_added_by.sql`; Olga has an office role with `job.create`.

- [x] Given Olga typed the email, when she is turned off or removed from the team, then `email_added_by` is null
- [x] Given Olga typed the email, when she is erased or deletes her account, then it is null
- [x] Given Olga was removed and came back as a tech, then an email she typed names her (guard)
- [x] Given Dani, a tech, typed it, when Dani is turned off, removed or erased, then it is as before (guard)
- [x] Given Olga's email and Olga turned off, when Olive opens the customer (`getCustomer`), then `emailAddedBy` is null

## Permissions

- [x] Given Olga had an office role in B and was a tech in A, then A's customer still names her (guard)
- [x] Given a signed-in person or `jovi_api` at the database, when they call `identity.last_role_can`, then it is refused

Out of scope: see `shape.md`.
