# Tasks: Customers on web (B105, W6)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to `reference/product-spec.md` F8, F10 and 8.6,
`reference/v0-acceptance.md` "F8, F10" and "Security and permissions", and ADR 0010. The two
list fields (`lastAddress`, `lastJob`) are F8 "past jobs" and the address that F8/F10 search
already matches. Owes and Possible duplicates / Merge stay out of scope (needs-edan #206).

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): add `lastAddress` and `lastJob` to `customerListItemSchema`,
      `pnpm contract`, stage `openapi.yaml`; pgTAP lines in `supabase/tests/customer_history.sql`;
      repo and route tests (customers module); B25 fixtures get the new fields; web vitest for
      `customers.ts`, the page with `renderToString`, Drawer focus `*.dom.test.tsx`, `/customers` route
- [x] 3. Migration: `jobs.customer_last_job` (new door), `customers.search` (create or replace)
- [x] 4. API: repo maps `last_address`, `last_job`
- [x] 5. Move down to `features/ui`: `PagingFooter` (words passed in), `SEARCH_DEBOUNCE_MS`,
      `readBusinessDay`, `firstBusinessWith` (`viewAllBusiness` uses it); jobs imports them
- [x] 6. `apps/web/src/features/customers/`: `customers.ts`, `api.ts`, `hooks/use-customers.ts`,
      `components/` (CustomersTable, CustomerDrawer), `pages/customers-page.tsx`, `index.ts`;
      `routes/customers.tsx`; words in `src/i18n/en.ts`
- [x] 7. Docs: `apps/web/AGENTS.md` (customers feature, moved pieces)
- [ ] 8. `pnpm verify` green, reviewers (`code-reviewer`, `spec-verifier`, `security-reviewer`,
      `db-reviewer`), retro, PR ready
  - [x] `pnpm verify` green
  - [x] Reviewers: `code-reviewer` no blockers (gap and nits fixed: "more failed" drawer state,
        totals by `businessId`, `timeZone` null typed), `spec-verifier` matches spec,
        `security-reviewer` OK, `db-reviewer` OK
  - [ ] Retro, PR ready
