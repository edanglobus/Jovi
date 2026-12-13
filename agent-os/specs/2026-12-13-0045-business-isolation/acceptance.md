# Acceptance: Business isolation and permission matrix suite (B05)

Each line becomes one pgTAP assertion with the same words, in
`supabase/tests/business_isolation.sql`. Sources: `reference/v0-acceptance.md` Security lines 1
and 2, `reference/product-spec.md` 8.6.

## Coverage

- [x] Given every business table, when its fixtures are checked, then it has rows of business A and business B
- [x] Given every table in the app schemas, when it is checked, then it has a business_id or is a named exception
- [x] Given every table in the app schemas, when it is checked, then row level security is on
- [x] Given every table in the app schemas, when its grants are checked, then signed-in users and anon can only read it
- [x] Given every business table, when its grants are checked, then signed-in users and anon read whole rows or nothing
- [x] Given every view in the app schemas, when its grants are checked, then signed-in users and anon can read none that skips row level security
- [x] Given every security definer function in the app schemas, when its grants are checked, then signed-in users and anon can run none

## Permissions

- [x] Given an owner of business A with their token, when they read every business table, then they get no row of business B
- [x] Given an owner of business A with their token, when they read every business table they may read, then they see rows of business A
- [x] Given a tech of business A with their token, when they read every business table, then they get no row of business B
- [x] Given an owner of business A with their token, when they update or delete rows of business B in every business table, then no row changes
- [x] Given the anon role, when it reads every business table, then it gets no rows
- [x] Given a signed-in user whose token has no business, when they read every business table, then they get no rows of a business they are not in

## Permission matrix

- [x] Given the permission matrix, when the permission catalog is read, then every action row has its keys and the catalog has no other key

## Out of scope

- API endpoints: no `/v1` route exists yet (the route contract is PR #24). The first module with
  routes (B07) adds HTTP tests that user A gets 404 for B's records and that every route declares
  a permission
- Insert of a business B row by user A as a separate test: `authenticated` has no insert grant
  on any business table, which the grants line checks for every table
- Tech vs tech rows of the matrix ("own only"): the tables do not exist yet; each module adds
  them (see the coverage map)
- The API's limited DB role (rls standard) does not exist yet. When it is created (B07), add it
  next to `authenticated` in the grants and read checks
- Many businesses per person (ADR 0010) is B34
- Tests for who may do each matrix action (owner yes, tech own only): each module adds the tests
  for its rows. `standards/testing/permission-matrix.md` lists where each row is tested or which
  backlog item adds it
- Storage buckets under `business_id/` come with the first bucket
