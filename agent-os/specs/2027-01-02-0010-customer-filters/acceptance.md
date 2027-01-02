# Acceptance

## The list (API)

- [x] Given no filters and no order, then the list is as before
- [x] Given `standing`, then only customers with an open job (`coming_up`), a job not paid (`not_paid`), or either when both are asked
- [x] Given a ready `lastJob`, or days from and to, then the last job's day in the business time zone is in them, both ends too
- [x] Given `jobCount`, `paidCents` or `owesCents` with one end or both, then only customers inside, both ends too; paid up to 0 is who paid nothing yet
- [x] Given job types, cities and techs, then one job that is not canceled has one of each; a renamed job type still finds its old jobs, and a city any case
- [x] Given filters and a search together, then both hold, and `total` counts what is left
- [x] Given an `order`, then the list is by last job (latest or oldest), name, jobs, paid (most or least) or owed, and its pages miss and repeat nobody
- [x] Given a cursor of another order, then 400
- [x] Given a customer who owes, then the row says how much with tax; 0 when the job has no price yet, null when nothing is owed
- [x] Given a range from above to, then 400

## The choices and the kept mixes (API)

- [x] Given jobs, then the choices are the types, cities and techs they have, and nothing of another business
- [x] Given a mix is kept, then only that person reads it, in that business; the same name replaces it; number 21 is refused
- [x] Given kept mixes of Jobs and of Customers, then neither list shows the other's

## Permissions

- [x] Given no `customer.view`, then 403 on every route; given another business, then 404
- [x] Given `customer.view` without `job.view_all`, then no techs are offered, a filter by tech finds nobody, and nothing says who owes

## Web

- [x] Given Customers, then All, Coming up and Not paid are beside the title, and Filters beside the search
- [x] Given Filters is open and something is picked, then the list behind changes at once and the button says how many
- [x] Given picks, then each is a chip over the list; its x drops it, and Clear all drops them all
- [x] Given the head of a column is pressed, then the list is by it; pressed again, the other way round (Customer and Owes you have one way)
- [x] Given Not paid, then the last column says what they owe
- [x] Given Keep these filters and a name, then it is under Your filters, and one press brings the mix back
- [x] Given a mix nobody fits, then the page says so and offers to clear it

## Phone

- [x] Given Customers, then the same pills and Filters are under the search, and nothing more until a pick
- [x] Given Filters, then each line says what is picked and opens its own choices; no City or Who did it when there is nobody to pick
- [x] Given a number typed from and to, or a ready choice, then the button says how many customers fit
- [x] Given picks, then the chips are over the list, and the title of the list says the sort
