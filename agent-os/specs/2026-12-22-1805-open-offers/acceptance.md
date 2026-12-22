# Acceptance: A tech's open offers, and jobs that day (B376)

Each line becomes one test with the same words. Source: `../2026-12-22-0900-ux-review/acceptance.md`,
sections "Offers and next job on a tech's Today" and "Assign a tech on the phone".

## Open offers

- [x] Given two open offers, then the API lists them with type, time, area and sent time, and no address, phone, customer name or price
- [x] Given an accepted, declined or expired offer, then it is not listed
- [x] Given two open offers, then the newest sent comes first
- [x] Given open offers in two businesses, then one list has both, each with its business id
- [x] Given an open offer, then the list has the same fields and values as `getOffer`
- [x] Given no open offer, then the list is empty

## Who sees them

- [x] Given another tech's open offer, then it is not listed
- [x] Given a tech turned off in one business, then that business's offers are not listed
- [x] Given a member who can't accept jobs any more, then their offers are not listed
- [x] Given no sign in, then the answer is 401
- [x] Given a role other than the API, when it calls the new functions, then it is refused

## Jobs that day

- [x] Given the techs, then each has how many jobs they hold on the job's day, in the business time zone
- [x] Given a job in the evening that is the next day in UTC, then it counts on the business's day only
- [x] Given done, canceled, deleted, new and offered jobs that day, then only the done one counts
- [x] Given a tech who holds the asked job, then it counts
- [x] Given a tech's jobs in another business, then they do not count

## Out of scope

- The phone screens (B352, B377), Today for owners (B375)
- Miles on the list: `measureOfferDistance` stays per offer
