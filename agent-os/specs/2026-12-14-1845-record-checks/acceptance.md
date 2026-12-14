# Acceptance: Record checks enforced (B40)

Database lines become pgTAP (`supabase/tests/`); API lines become vitest in `apps/api/src/platform/http/`.

## Record checks (API)

- [x] Given a signed-in route whose handler never calls assertCan or assertMember, when it is called, then the answer is 500 internal_error and the handler's data is not sent
- [x] Given a handler that calls assertCan, when it is called, then it answers as before
- [x] Given a handler that calls assertMember, when it is called, then it answers as before
- [x] Given a route whose contract has noBusinessCheck, when its handler checks nothing, then it answers as before
- [x] Given every `*.routes.ts` file, when its mountRoute calls are read, then each handler calls assertCan or assertMember unless its contract has noBusinessCheck
- [x] Given the contract routes, when the mountRoute calls are read, then every route that needs sign-in is mounted
- [x] Given the contract, when noBusinessCheck is read, then only createBusiness, joinInvite, listNotifications and readNotification have it, each with a reason

## Per-key list helper (database)

- [x] Given a person who holds a key in business A only, when they ask for the businesses with that key, then they get A only
- [x] Given a person whose membership is disabled, or whose role lacks the key, when they ask, then the business is not in the list
- [x] Given every business and key in the fixtures, when the helper and platform.can answer, then they agree
- [x] Given anon, when it calls the helper, then it is denied
- [x] Given the policies on jobs, job events, job parts, ledger entries, settlements, customers and job offers, when they are read from the catalog, then none calls platform.can per row

## One person in two businesses (database)

- [x] Given Dan owns business A and is a tech in B, when he reads every business table, then in B he sees only the rows a tech sees by membership alone
- [x] Given the same Dan, when he reads every business table, then in A he sees the same tables as A's owner
- [x] Given Dan's membership in B is disabled, when he reads every business table, then he sees no row of B and A is unchanged

## Token size (database)

- [x] Given a person in 21 businesses, when the token hook runs, then `businesses` holds the 20 oldest memberships
- [x] Given a person in 20 or fewer businesses, when the hook runs, then every business is in the token

## Out of scope

- A DB-backed API route sweep (B49); the static scan plus runtime guard stand in
- Lists with a business filter (B41)
