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
- Writes: `authenticated` gets only `select` on business tables (rls standard), so table and
  column write privileges are checked from the catalog for every table. An update and a delete
  with no WHERE and no column read are also tried as owner A (so only the write policies can
  stop them); they must reach no more rows than A may read, and B's rows must be unchanged
- Every table in the app schemas either has `business_id` or is a named exception
  (`identity.users`, covered by `identity_rls.sql`; global catalogs). RLS is on for all of them
- Views and security definer functions skip RLS, so none may be open to `authenticated` or
  `anon` (a view with `security_invoker=true` is fine)
- A positive check: owner A sees rows of A in every table they may read, so a policy that hides
  everything can't pass as isolated
- `anon` and a token with no business get no rows from any business table
- Works before and after B34 (membership-based RLS): the token carries both `sub` and
  `business_id`, and the fixtures give A's users active memberships in A only
