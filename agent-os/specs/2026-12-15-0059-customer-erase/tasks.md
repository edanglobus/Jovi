# Tasks: Delete customer data on request (B59)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to `reference/product-spec.md` 8.6, `reference/v0-acceptance.md`
and ADR 0011. Backups need a product decision: issue #189, out of scope. The B61 lines (job
details) are derived the same way: backlog row B61, product spec 8.6 and ADR 0011.

- [x] 1. Save spec documentation; contract `eraseCustomer` written and exported (not in routes yet).
      The contract needs the key, so `customer.erase` is already in `permissionKeys`, in
      `20261215020200_customer_erase.sql` (catalog + owner backfill) and in the matrix lists
      (`identity_schema.sql`, `business_isolation.sql`, `permission-matrix.md`)
- [x] 2. Red (`test-writer`): add `eraseCustomer` to `customerRoutes`, `pnpm contract`, stage
      `openapi.yaml`; `supabase/tests/customer_erase.sql` and route tests from acceptance
- [x] 3. Same migration file (not merged yet): phone nullable when erased,
      `jobs.customer_has_open_job`, `customers.erase`
- [x] 4. API: repo `erase`, use case, `mountRoute` handler with `assertCan`
- [x] 4b. B61 folded in after security review: red tests, then `jobs.erase_customer_details`
      in the same migration, called by `customers.erase`
- [x] 4c. Stored answers (security review of PR #187): red pgTAP and API db test, then
      `jobs.customer_job_ids` and `platform.forget_answers` in the same migration
- [ ] 5. `pnpm verify` green, reviewers (`security-reviewer`, `db-reviewer`), retro, PR ready
