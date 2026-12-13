# Shape: Business isolation and permission matrix suite (B05)

## Scope

A test suite that proves business A never sees or changes business B's data, written so it
covers every business table by itself, plus a map of the permission matrix (product-spec 8.6)
to the tests that cover each row. Sources: `reference/v0-acceptance.md` Security ("A user of
business A never gets a row of business B ... any direct DB query with their token", "Every row
of the permission matrix is covered by a test"), `reference/product-spec.md` 8.6 (tests for every
rule including cross-tech and cross-business denial).

- `supabase/tests/business_isolation.sql`: finds every business table (a `business_id` column,
  or `identity.businesses`) from the catalog and checks each one, so a new module's table is
  checked with no new test code
- Fixtures: rows of business A and B in every business table. A test fails when a business table
  has no row of both, so a new module must add its fixtures (no empty, always-green check)
- `agent-os/standards/testing/permission-matrix.md`: each matrix row, its permission keys, and
  the test that covers it today or the backlog item that adds it

## Decisions

- Checked as a signed-in owner of A (the widest role) and a tech of A. A table the role may not
  read at all (permission denied) counts as isolated
- Writes: `authenticated` gets only `select` on business tables (rls standard), so insert,
  update, delete and truncate privileges are checked from the catalog for every table. The
  update and delete of B's rows are also tried as user A and must change nothing
- `anon` and a token with no business get no rows from any business table
- Works before and after B34 (membership-based RLS): the token carries both `sub` and
  `business_id`, and the fixtures give A's users active memberships in A only
