# Acceptance: Cap businesses owned per person (B48)

Source: B07 security review (backlog B48). `POST /v1/businesses` is open to any signed-in person
with a verified phone, and each call adds a business, two roles, every permission row and the
trade pack's job types. Without a cap one account can fill the database. The pilot is one
business; the product spec lets a person own more than one (ADR 0010), so the cap is generous.
Database lines become pgTAP in `supabase/tests/owner_onboarding.sql`; API lines become vitest in
`apps/api/src/modules/identity/` and `packages/shared/src/contract/`.

## Database

- [x] Given a person who owns 5 live businesses, when they create another, then the answer is outcome `business_limit_reached` and no business, role or membership is saved
- [x] Given a person who owns 5 live businesses, when they send the id of one they already own again, then the answer is still `existing` (a retry is never refused)
- [x] Given a person who owns 4 live businesses and one deleted business, when they create one more, then it is created (only live businesses count)
- [x] Given a person who is a tech (not owner) in 5 businesses, when they create a business, then it is created (only owned businesses count)

## API

- [x] Given the database answers `business_limit_reached`, when the business is posted, then the answer is 409 `business_limit_reached` and no trade pack is loaded
- [x] Given the contract, when the OpenAPI is built, then `createBusiness` lists 409 `business_limit_reached`

## Permissions

- No new action: the route stays `signed_in`. The cap is per person, across all businesses

## Out of scope

- A rate limit per IP or per minute (the cap bounds the total; a shared limiter comes with B42)
- Plan based limits (B86, plans as data): the cap is an abuse guard, not a plan limit
- Deleted businesses don't count, so a future "delete business" feature must limit delete and
  create again too (security review note)
- A test of two creates at once (needs two connections, B49)
