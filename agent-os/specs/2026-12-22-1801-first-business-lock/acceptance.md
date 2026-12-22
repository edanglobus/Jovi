# Acceptance: First business lock (B363)

Each line becomes one test with the same words. Source: the review of #636, backlog B363. Race
lines run on two connections in forced order (`pnpm test:db`).
People: Noa has a login with a verified phone, no `identity.users` row and no business.

## A person with no user row yet

- [x] Given Noa creates her first business and deletes her account at the same time, when the create comes first, then the create gets 201 and the delete gets 200 with that business in closedBusinessIds, the business is closed and her membership there is ended
- [x] Given Noa creates her first business and deletes her account at the same time, when the delete comes first, then the delete gets 200 with no closed business and the create gets 409 phone_not_verified, and no business or membership is made
- [x] Given Noa taps Delete my account twice at the same time, when both run, then both get 200 with the same deletedAt
- [x] Given Noa opens an invite to Bright Home while her account delete is still running, when both finish, then the join gets 404 invite_not_found, the delete gets 200, and she has no membership there

## No change otherwise

- [x] Given a person who has a user row, when they create, join or delete, then the B323 and B356 tests still pass (same answers)

## Permissions

- [x] Given anon, authenticated or service_role, when they run identity.create_business or identity.delete_my_account, then they are refused (the existing B356 and B323 tests)

## Out of scope

- Any route, contract or screen change
