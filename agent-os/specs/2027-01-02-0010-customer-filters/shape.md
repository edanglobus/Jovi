# Filters on Customers (B1002)

Edan, 2027-01-01: "can you add also filter inside the customer page?", then "Do the filter more flexible". He approved
the After pictures on 2027-01-02: `design/v4/servlex-look/customer-filters/`.

Who and where: an owner looking for the people to call again, or who still owes, at a desk or between two jobs.
One clear thing: three pills for what is asked every day; all else waits behind Filters.
Made for the trade: real answers (Rekey, Summit, paid over $500), never a query builder.
Left out: customer types (there is one kind of customer), job source (not built, B981), removing a kept mix (as on Jobs).

## Choices made

- Groups add up (and); picks inside one group widen it (or)
- Job type, city and who did it are asked of the same job, canceled ones left out: "a rekey in Summit by Dana"
- "Coming up" is an open job, as on the customer's page. "Not paid" is a job closed without the money (B933)
- City is known only when the address came from the suggestions. No known city: no City group
- Who did it is there only with job.view_all
- A kept mix keeps the sort too. Ready choices ("Last month") move with the calendar, picked days stay
- The days are those of the customer's own business

## Routes

| Route                              | Access              | Input                                            | Answer                                          |
| ---------------------------------- | ------------------- | ------------------------------------------------ | ----------------------------------------------- |
| POST `/v1/customers/search`        | as before           | new, optional: `filters`, more values of `order` | rows also say `owesCents`                       |
| GET `/v1/customers/filter-choices` | customer.view, live | `businessId` optional                            | `jobTypes`, `cities`, `techs` that some job has |
| GET `/v1/customers/saved-filters`  | customer.view       | `businessId`                                     | the caller's own, last changed first            |
| POST `/v1/customers/saved-filters` | customer.view       | `businessId`, `name`, `filters`, `order`         | the set; 422 `too_many_saved_filters` past 20   |

## Database

- `customers.list` is the one read; `customers.search` calls it, for the API that runs during the deploy. Drop it later
- The sets live in `jobs.saved_filters` with a new `page`, so every erase that clears that table clears these too
