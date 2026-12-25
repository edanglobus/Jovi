# Acceptance: jobs whose estimate waits for an answer (B594)

Each line becomes one test with the same words, but the "Real browser" line, checked by hand. "The filter" is
`estimateWaiting: true` on `searchJobsTable`.

## The same jobs as the card

- [ ] Given sent estimates of every result, when the filter is on, then the jobs and `totalCents` are the count and money of `getMoneyToActOn`'s waiting row, to the cent
- [ ] Given 11 sent estimates that all wait, then the job of the one sent longest ago is not listed
- [ ] Given a draft, approved or declined estimate, or a job that is done or canceled, then the job is not listed
- [ ] Given a waiting estimate past its valid until date, then the job is listed
- [ ] Given an estimate sent in 3 versions, then the job is listed once, with the newest sent version's total
- [ ] Given a sent estimate with a newer draft, then the job is listed with the sent one's total
- [ ] Given no sent estimate, then no job is listed and every total is 0

## Money

- [ ] Given a waiting estimate of 43000 cents on a job quoted at 40000, when the filter is on, then `waitingEstimateCents` is 43000 and 43000 is in `stillToDoCents` and its group
- [ ] Given that job has no quote, then the same
- [ ] Given that job also has an unpaid invoice, then 43000 counts once, in `stillToDoCents`, and `unpaidCents` is 0
- [ ] Given a waiting estimate of $0.00, then the job is listed and adds 0
- [ ] Given no filter, then rows have no `waitingEstimateCents` and groups and totals are as before

## With other filters and pages

- [ ] Given the filter with a tech, a text or statuses, then both must match
- [ ] Given more waiting jobs than the limit, when every page is read by its cursor, then each shows once and the totals are the same on every page
- [ ] Given the filter, then `needsYouJobs` counts only waiting jobs and `allJobs` counts every job
- [ ] Given `jobs.jobs_table` called with the arguments of the version before, then it answers as before

## Permissions

- [ ] Given a tech, when they ask with the filter, then the answer is 403 `permission_denied`
- [ ] Given `job.view_all` without `job.close`, also when lost after the token was issued, then no job is listed and the totals are 0
- [ ] Given waiting estimates in business B, when the owner of A asks for A, then none of B is listed or added; when they ask for B, then 404 `not_found`
- [ ] Given a signed-in person or `jovi_api` at the database, when they call `jobs.last_estimates`, then it is refused

## Web: Insights

- [ ] Given 2 waiting estimates, then the Estimates card has the button "Follow up on 2", and pressing it opens Jobs on those jobs
- [ ] Given none is waiting, or no estimate was sent, then there is no button
- [ ] Given Jobs shows another business, or the person has no `job.close` in this one, then there is no button

## Web: Jobs

- [ ] Given `/jobs?estimates=waiting`, then the table asks with `estimateWaiting: true` and one chip says "Waiting, of your last 10 estimates"
- [ ] Given it is open, when × or Clear all is pressed or the business changes, then the URL is `/jobs` and the filter is no longer asked
- [ ] Given it is open, when a view, a filter or a search is picked, then the ask has both and the chip stays
- [ ] Given `estimates` with another value, then it is the plain list; with `month` or `view` too, then that one wins
- [ ] Given a row with `waitingEstimateCents`, then its amount is that total over "Estimate", also when it has an unpaid invoice
- [ ] Given a job of the list is open, when its estimate is approved by hand, then the list is read again
- [ ] Given a month drill or `/jobs?view=unpaid`, then it works as before
- [ ] Real browser, wide and at 393 px: card and chip look as in the pictures, nothing scrolls sideways

Out of scope: see `shape.md`.
