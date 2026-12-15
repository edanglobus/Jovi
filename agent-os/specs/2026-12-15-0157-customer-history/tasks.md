# Tasks: Customer history screen (B25)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to `reference/product-spec.md` F8 and 8.6,
`reference/v0-acceptance.md` "F8, F10" and "Security and permissions", and ADR 0010. Owes,
duplicates and merge, and the tech work view after close are out of scope (`shape.md`).

- [x] 1. Save spec documentation; contract `searchCustomers`, `getCustomer`,
      `customerListItemSchema` written and exported (not in `customerRoutes` yet)
- [x] 2. Red (`test-writer`): add both to `customerRoutes`, `pnpm contract`, stage
      `openapi.yaml`; pgTAP `supabase/tests/customer_history.sql` (+ `business_isolation.sql`
      rows); repo, route and DB-backed speed tests; mobile vitest for the pure logic
- [x] 3. Migration: `customers.search`, `customers.by_id`, `jobs.customer_spent`
- [x] 4. API: repo, use cases, `mountRoute` handlers (`assertMember`, `assertCan`)
- [x] 5. Phone: `features/customers` (list and card screens, hooks, i18n), routes
      `app/customers/*`, Customers button on the Jobs tab
- [ ] 6. `pnpm verify` green, reviewers (`code-reviewer`, `spec-verifier`, `security-reviewer`,
      `db-reviewer`), retro, PR ready
