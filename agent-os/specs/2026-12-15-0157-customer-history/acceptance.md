# Acceptance: Customer history screen (B25)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F8 and 8.6; `reference/v0-acceptance.md` "F8, F10" and
"Security and permissions"; ADR 0010. Contract and rules: `shape.md`.

## Customers list (`searchCustomers`)

- [ ] Given an owner with customers, when they list with no search, then they get their business's customers newest first, `limit` per page, and `nextCursor` reads the next page with no customer twice or missing; the last page has `nextCursor` null
- [ ] Given matching customers on two pages, when the first page is read, then `total` counts every matching customer
- [ ] Given a customer with phone +15551234567, when the owner searches "1234" or "555-12 34", then that customer is found (only digits count)
- [ ] Given a search of 3 digits, when it runs, then it does not match phones
- [ ] Given a customer named "Maria Lopez", when the owner searches "lop", then she is found (case does not matter)
- [ ] Given a customer whose last address is "2100 Ross Ave", when the owner searches "ross", then the customer is found
- [ ] Given a search "50%", when it runs, then `%` is matched as text, not as "anything"
- [ ] Given a customer with done jobs of 18000 and 4550 cents, a canceled job and an open job, when listed, then `pastJobCount` is 4 and `spentCents` is 22550
- [ ] Given a customer with a deleted done job, when listed, then its amount is not in `spentCents`
- [ ] Given an erased customer (B59), when the owner lists or searches their old phone, then they are not in the list or `total`

## Customer card (`getCustomer`)

- [ ] Given an owner and a customer of their business, when they get the customer, then they get 200 with name, phone, last address and past job count
- [ ] Given an erased customer, when the owner gets them, then 404 `not_found`
- [ ] Given a customerId that is not a UUID or no `businessId`, when the owner gets it, then 400 `validation_failed`
- [ ] Given a customer with jobs, when the owner searches jobs with that `customerId` (the card's job rows), then only that customer's jobs come back newest first, and `totals` gives the job count and the sum of their done amounts

## Errors

- [ ] Given a `q` of 1 character or over 100, or a cursor the API did not make, when listing customers, then 400 `validation_failed`
- [ ] Given no token, when listing customers or getting a customer, then 401 `not_signed_in`
- [ ] Given a caller whose token still lists customer.view, when the database refuses with 42501, then 403 `permission_denied` and the database's message is not shown

## Permissions

- [ ] Given a tech (no customer.view), when they list customers, then they get no customer and `total` 0
- [ ] Given a tech (no customer.view), when they list with their own `businessId`, then 403 `permission_denied` and the database is not asked
- [ ] Given a tech, when they get a customer of their own job, then 403 `permission_denied`
- [ ] Given a user of business A, when they list customers with or without a search, then they never get a customer of business B
- [ ] Given a user of business A, when they list with `businessId` of business B or get a customer of business B, then 404 `not_found`
- [ ] Given a person with customer.view in A and B, when they list with no `businessId`, then customers of both come in one list, each with its own `businessId` and `spentCents` of that business only
- [ ] Given a person disabled in business B and active in A, when they list customers, then no customer of B comes back
- [ ] Given a tech's own job closed less than 24 hours ago, when they list their jobs, then it shows the customer name and address; closed 24 hours ago or more, then both are null and no phone is answered
- [ ] Given a tech's own job closed 24 hours ago or more, when they search its customer's phone digits, name or address, then it is not found

## Speed

- [ ] Given 10,000 customers in one business, when the owner searches 4 phone digits or part of a name, then the answer comes in under 1 second

## Phone screens (pure logic, vitest)

- [ ] Given `businesses` with customer.view in one business, when the Jobs tab shows, then the Customers button shows; with no customer.view anywhere, it does not
- [ ] Given a list row, when it is shown, then it reads name (or "No name"), the US-formatted phone, "N jobs", and the spent money formatted from cents
- [ ] Given `searchJobs` totals for the customer, when the card shows, then "Total spent" is the done amount and "N jobs" the job count
- [ ] Given a job row of the card, when it is shown, then it reads job type, date in the business time zone, tech name (or none), and the status word
- [ ] Given no customers, when the list shows, then the empty state "No customers yet" shows; given a search with no match, then "No customers match" shows
- [ ] Given the list or card fails to load, when it shows, then an error with Try again shows, and loading shows while it loads

## Out of scope

- Owes card and chips, duplicate banner and merge, "New job for" button (B84), job numbers
  (B155), job notes in history, opening a job from the card, the tech work view after close,
  owner-set contact hours, filter chips, web (B105). See `shape.md`
