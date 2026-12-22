# Acceptance: customers who come back (B464)

Every line comes from "Customers who come back", "The module" or the rules and pictures of the approved parent
spec `2026-12-22-2030-insights-v4`. Lines marked (parent) keep its words. SQL lines:
`supabase/tests/returning_customers.sql`. Rule lines: tests in `apps/api/src/modules/analytics/domain/`. Route
lines: `returning-customers.routes.test.ts`.

## New and returning

- [ ] Given a customer's second finished job in the business, then it counts as came back; the first does not (parent)
- [ ] Given the customer's earlier job was in another business, then it does not count (parent)
- [ ] Given the customer's earlier job was canceled, deleted or is still open, then the next one is their first
- [ ] Given two finished jobs of a new customer on one day, then one is new and one came back
- [ ] Given a job closed at 11 PM on the last day of a month in the business time zone, then it is in that month
- [ ] Given a month, then new and came back add up to the jobs, charged and kept of `getOwnerInsights`, to the cent
- [ ] Given 20 of 87 jobs from past customers and 24 of 106 the month before, then the title says 2299 basis points and `same`
- [ ] Given a higher or lower whole percent than the month before, then the title says `more` or `fewer`
- [ ] Given 2 done jobs, then the title says `not_enough_jobs`; with none, `no_jobs`
- [ ] Given a month before with under 3 done jobs, then `against` is null
- [ ] Given the 6 months, then they come oldest first and an empty month has zeros

## Kept from past customers (cents)

- [ ] Given December 22, when the owner reads December, then `before` is November 1 to 22
- [ ] Given a month before with no finished job, then `before` is null and its days are empty
- [ ] Given parts the business paid, then they come off what was kept; parts the tech paid do not
- [ ] Given a corrected amount, then the numbers use the corrected one
- [ ] Given a job of 0 dollars, then it counts as a job and adds no money
- [ ] Given no job from past customers, then their average is null and the money is 0
- [ ] Given booked jobs of past customers with and without a quoted price, then expected adds only those with one and counts both
- [ ] Given a booked job of a customer with no finished job, then it is not in expected
- [ ] Given a finished month, then expected is null and the booked line is empty

## Come back rate

- [ ] Given December, then the rate counts first jobs of July, August and September
- [ ] Given a first job less than 2 months old, then it is not in the come back rate (parent)
- [ ] Given a first job on July 5, then a finished job on September 5 came back in time and one on September 6 did not
- [ ] Given a first job on July 31, then a finished job on September 30 came back in time and one on October 1 did not
- [ ] Given a second job in the rate's months whose first job was before them, then it is not a first job
- [ ] Given a customer who came back 3 times in 2 months, then they count once
- [ ] Given 43 of 193 first jobs, then the rate is 2228 basis points; with no first job it is null
- [ ] Given a first job of one type and tech and a second of others, then it counts under the first's
- [ ] Given a smart lock install at 7 of 20 and a rekey at 15 of 48, then the title names the smart lock install with 3500
- [ ] Given the highest rate has under 3 first jobs, then it shows and the best with 3 or more is named
- [ ] Given rows with first jobs but none with 3, then the title says `not_enough_jobs`; with no row, `no_jobs`
- [ ] Given nobody came back, then both titles are null
- [ ] Given one tech with first jobs, then the title says `one_tech`
- [ ] Given first jobs closed with no tech, then that row is last and never named
- [ ] Given a renamed job type, then its old and new versions are one row
- [ ] Given two rows with the same rate, then the one with more first jobs comes first

## Best customers

- [ ] Given customers with 9, 4, 4, 3, 3 and 2 finished jobs, then the first 5 show, and of the two with 4 the one who paid more is first
- [ ] Given a customer with 1 finished job, then they are not in the list
- [ ] Given the top customer has 2 jobs, then the title says `not_enough_jobs`
- [ ] Given October is asked in December, then jobs of November and December do not count for a customer
- [ ] Given a customer saved without a name, then the row has a null name

## Call again

- [ ] Given a customer with 2 finished jobs and none for 3 months, then they are to call again; with a job booked, they are not (parent)
- [ ] Given December 22, then a last job on September 22 is quiet and one on September 23 is not
- [ ] Given a customer with 1 finished job, then they are not to call again
- [ ] Given a customer whose only open job should have started yesterday, then they are not to call again
- [ ] Given a customer whose booked job was canceled, then they are to call again
- [ ] Given more than 100 customers, then the answer has the 100 with the most charged and `total` counts all
- [ ] Given a past month is asked, then `callAgain` is still today's count and equals the list's `total`

## Permissions and privacy

- [ ] Given a person without `customer.view`, then the call again list answers `permission_denied` (parent)
- [ ] Given a person with `customer.view` but without `analytics.view_all`, then both routes answer `permission_denied`
- [ ] Given a person without `customer.view`, then `getReturningCustomers` answers 200 with `bestCustomers` null and no customer id or name in it
- [ ] Given a person who lost either action after the token was issued, then the database decides: 403, or `bestCustomers` null
- [ ] Given a person who is not in the business, or was removed after the token, then both answer 404 `not_found`
- [ ] Given an owner of two businesses, when they ask for one, then no job, money or customer of the other is in the answer
- [ ] Given an erased customer, then they are in no list (parent), not in `callAgain`, and their jobs still count in the numbers
- [ ] Given `getReturningCustomers`, then it has no phone, email or address; the call again list has the phone and no email or address
- [ ] Given the database, then only `jovi_api` can run `analytics.returning_customers` and `analytics.call_again`, and no role can run the inner functions

## Input

- [ ] Given a wrong businessId or month, or a month after the current one, then the answer is 400 `validation_failed`
- [ ] Given month `0001-03`, then `getReturningCustomers`, `getOwnerInsights` and the other month routes answer 400 `validation_failed`, not 500
- [ ] Given month `0002-01`, then `getReturningCustomers` and `getOwnerInsights` answer 200

## First jobs

- [ ] Given fewer than 10 jobs done ever, then `hasCharts` is false; with 10, true
- [ ] Given no job ever, then every list is empty and every title says `no_jobs`

## The module

- [ ] Given `pnpm boundaries`, then nothing imports the analytics module except through its `index.ts` (parent)
- [ ] Given another module's schema, then analytics functions call its definer functions and read none of its tables (parent)
- [ ] Given `getOwnerInsights`, then its answer is unchanged

Out of scope: see `shape.md`.
