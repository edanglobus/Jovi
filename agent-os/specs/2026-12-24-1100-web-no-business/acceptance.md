# Acceptance: the web after a refusal (B566)

Each line becomes one test with the same words. "Refused" is any of `not_found`, `permission_denied`, `no_business`:
a test of a refusal runs all three unless the line names one. Lines marked (guard) hold today.

## The page's query client

- [x] Given a read that showed data, when it is refused, then its data is gone and the error stays
- [x] Given a refused read, when the next try gets a 500 or no answer, then no data shows
- [x] Given a list by pages, when the next page is refused, then the pages before go too, and Try again starts at page one
- [x] Given a read that showed data, when it gets a 500, then the data stays (guard)
- [x] Given a refusal, then the read is asked once; given a 500, then 3 more times
- [x] Given one read is refused, then another read's data stays
- [x] Given a refused read, when it is answered again, then its data shows
- [x] Given a session ended, then the new client has the same rule

## Pages: a refusal, then a 500

- [x] Given Jobs is refused, when the next read gets a 500, then no row and no open job show at any moment, also while it is asked
- [x] Given Jobs is refused after a filter changed, when it or another filter is asked, then the rows of the filter before don't show
- [x] Given older jobs past Last 7 days are refused, when the next read gets a 500, then the held rows don't show
- [x] Given the open job's detail is refused, when its next read gets a 500, then the customer's name doesn't come back; another job opened next shows its name
- [x] Given the business day is refused with a job or a customer open, when it is asked again, then no row, name or phone shows until the list is read again
- [x] Given Customers is refused with a customer open, when the next read gets a 500, then no name or phone shows, also while it is asked
- [x] Given the open customer's jobs are refused, when the next read gets a 500, then no job of theirs shows
- [x] Given Money is refused, when the next read gets a 500, then no balance, line, settlement or question shows
- [x] Given a tech's lines or an old settlement are refused, then their amounts leave the panel
- [x] Given the next page of questions is refused, then no question shows
- [x] Given the balances and the business day are refused, when Try again is pressed once, then Money shows
- [x] Given Jobs is refused with the Mark paid check open, then the check closes, and its number and total don't show after a 500, offline or once the list is back
- [x] Given Jobs is refused while Mark paid is being sent, when it gets a 500 or no answer, then a line says to check the invoice, with no number or total
- [x] Given the open job's detail is refused with Close the job open, then the tech's name, the job's amount and the split don't show, also after a 500, and nothing can be sent
- [x] Given the open job's detail is refused with a typed amount in Close the job, then the typed amount stays and the button is off, also while the job is asked again
- [x] Given the split for a typed amount is refused, when it is asked again, then no older split shows, in the job panel and in Money
- [x] Given the calendar is refused, when the next read gets a 500, then no job shows
- [x] Given the calendar is refused with Assign open, then the panel closes and stays closed
- [x] Given the calendar is refused with Today's Assign open, then the panel closes and stays closed
- [x] Given Team is refused, when the next read gets a 500 or the browser is offline, then no member, invite or past member shows
- [x] Given Team is refused with an invite open, then its panel closes and stays closed
- [x] Given Team is refused with a past member's erase open, then it closes and stays closed
- [x] Given a change of a tech is refused, when Try again is pressed offline, then no member shows
- [x] Given the notifications are refused, when the next read gets a 500, then no notification shows
- [x] Given an estimate's or an invoice's page is refused, when the next read gets a 500, then no customer or amount shows (guard)

## `no_business` is a refusal

- [x] Given Jobs, Customers, Money or Calendar gets `no_business`, then the page shows its error, not the held rows under "Couldn't refresh"
- [x] Given the calendar gets `no_business`, then it is not asked again every 15 s
- [x] Given Today gets `no_business`, then the held board goes and nothing polls
- [x] Given Insights is refused, then its held names don't come back after a 500 and nothing is asked in a loop
- [x] Given an export's read gets `no_business`, then its row says "This file is no longer available" with no Download
- [x] Given a queued export's read is refused, then it is not asked again, the banner says the export didn't finish and Export to Excel is back on

## A refused write says why and reads again

- [x] Given an assign or a send gets `no_business`, then it says "This job is no longer there.", with its panel open and after it closed
- [x] Given a cancel gets `no_business`, then it says "You can't cancel jobs in this business." with no Try again, and the jobs are read again
- [x] Given a tech share is refused, then it says "This job is no longer available." and the jobs are read again
- [x] Given a close or its photo gets `permission_denied` or `no_business`, then there is no Try again and the jobs are read again
- [x] Given a close gets `not_found`, then it says the job changed, as today (guard)
- [x] Given an edit gets `permission_denied` or `no_business`, then it says "You can't edit jobs in this business." and the jobs are read again
- [x] Given a correction is refused in the job panel or in Money, then its words are as today and what is on screen is read again
- [x] Given a Download is refused, then its row says "This file is no longer available"
- [x] Given any write above gets a 500, then its words and Try again are as today (guard)
- [x] Given an estimate's or invoice's action gets `no_business`, then it says no access or leaves the page, and reads again (guard)

## Permissions

- [x] Given business A is refused and the person picks business B, then B shows and nothing of A does
- [x] Given one job is refused, then the list keeps its other jobs

## Out of scope

- Settings and New job: see `shape.md`, "Left for a follow-up"
- The phone app; what the API answers
- Dropping every read of a business after one refusal (Insights only)
