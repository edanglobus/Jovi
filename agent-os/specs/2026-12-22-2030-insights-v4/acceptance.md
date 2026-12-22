# Acceptance: better insights

Each line becomes one test with the same words.

## Owner numbers (B458)

- [ ] Given December 22, when the owner reads December, then the change is against November 1 to 22
- [ ] Given a finished month, then the change is against the whole month before
- [ ] Given any month, then kept + techs' pay + parts = charged, to the cent
- [ ] Given a tech, then their kept and canceled numbers add up to the business's with the other techs'
- [ ] Given a tech who also works for another business, then the owner's answer has only this business's jobs and no sign of the other
- [ ] Given a job at 11 PM Friday in the business time zone, then it counts as Friday, 11 PM
- [ ] Given a job canceled as "Made by mistake", then it is not in "What got away"
- [ ] Given a job type with 2 jobs, then it is never named as the best per job
- [ ] Given booked jobs with and without a quoted price, then expected adds only those with one and says how many
- [ ] Given a finished month, then there is no expected number
- [ ] Given a person without `analytics.view_all`, then the owner numbers answer `permission_denied`

## Tech numbers (B459)

- [ ] Given a tech, then every number comes only from their own done jobs in that business
- [ ] Given a week, then its days add up to the week and its jobs to each day, to the cent
- [ ] Given a tech asks for another tech's numbers, then the answer is 404

## Money to act on (B463)

- [ ] Given unpaid invoices, then under 7, 8 to 30 and over 30 days add up to the unpaid total, to the cent
- [ ] Given an invoice that was replaced or paid, then it is not unpaid
- [ ] Given the last 10 sent estimates, then approved, waiting and declined add up to 10; with fewer, to all of them
- [ ] Given a draft estimate, then it is not counted

## Customers who come back (B464)

- [ ] Given a customer's second finished job in the business, then it counts as came back; the first does not
- [ ] Given the customer's earlier job was in another business, then it does not count
- [ ] Given a first job less than 2 months old, then it is not in the come back rate
- [ ] Given a customer with 2 finished jobs and none for 3 months, then they are to call again; with a job booked, they are not
- [ ] Given an erased customer, then they are in no list
- [ ] Given a person without `customer.view`, then the call again list answers `permission_denied`

## The module (B458, B459, B463, B464)

- [ ] Given `pnpm boundaries`, then nothing imports the analytics module except through its `index.ts`
- [ ] Given another module's schema, then analytics functions call its definer functions and read none of its tables

## Screens (B460, B461, B462, B465)

- [ ] Given Insights, then the first card is what the person kept or earned, and only it is tinted
- [ ] Given a chart, then each value can also be read as text, with a screen reader and without color
- [ ] Given fewer than 10 jobs ever, then the page shows the jobs and no charts
- [ ] Given the owner taps a tech, then that tech's page opens
- [ ] Given "See the jobs" on What got away, then Jobs opens with the same canceled jobs
- [ ] Given a tech taps a day in My month, then My week opens on that week
- [ ] Given a tech with 2 employers, then Compare shows each one's money and no total of both
- [ ] Given a tech with 1 employer, then there is no Compare
- [ ] Given Call on a customer to call again, then the phone's dialer opens with their number
- [ ] Given any insights screen, then no time on job and no pay per hour shows
- [ ] Given a 393 px phone, then nothing scrolls sideways
