# Acceptance: Read the business default share (B254)

Each line becomes one test with the same words. Tests are written before code.

## Read route

- [ ] Given business A with default percent 40, when its owner reads `GET /v1/businesses/{A}/split`, then the answer is 200 `{ split: { businessId: A, defaultTechPercent: 40 } }`
- [ ] Given the owner set A's default to 45 with `PUT /v1/businesses/{A}/split`, when they read it again, then it reads 45
- [ ] Given a business id that is not a uuid, when it is read, then the answer is 400 `validation_failed`
- [ ] Given business A was removed, when its owner reads its split, then the answer is 404 `not_found`
- [ ] Given the read, when it runs, then no audit row is written

## Web member drawer

- [ ] Given every tech of A has a custom percent and A's default is 40, when the owner opens a tech's drawer, then "Business default" reads 40%
- [ ] Given a tech who follows the default shows 35% in use but the split read answers 40, when the drawer opens, then "Business default" reads 40% (the read wins)
- [ ] Given the split read has not answered or failed, when the drawer opens, then "Business default" shows no number and Save still works
- [ ] Given the owner of A opens the Team page, when the split is read, then `GET /v1/businesses/{A}/split` is sent with A's id

## Permissions

- [ ] Given a tech of A (no `team.manage`), when they read A's split, then the answer is 403 `permission_denied`
- [ ] Given the owner of A, when they read business B's split, then the answer is 404 `not_found`
- [ ] Given a caller without `team.manage` in a business, when they call `identity.business_split` in the database, then it raises 42501, for another business too

## Out of scope

- **Web Settings** for the default split: the Settings page is still "coming soon"; its own row
  builds it and uses this route (and `setBusinessSplit`)
- **Changing the default** from the member drawer: the design shows no such control
- **Phone app** reads: the phone does not show the default today
