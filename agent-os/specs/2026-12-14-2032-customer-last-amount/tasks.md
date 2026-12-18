# Tasks: Customer chip shows the last job amount (B83)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract (first build commit, with the route change): `customerLookupSchema` on
      `lookupCustomer`, `pnpm contract`, openapi.yaml. It changes an existing answer, so it
      cannot land alone: the pre-commit typecheck fails until the handler returns the new field
- [x] 3. Tests (red): pgTAP `customer_last_amount.sql`, customers repo and route, `formatMoney`
      option, `customerChipText`
- [x] 4. Migration: `jobs.last_done_amount`, `customers.find_by_phone` with
      `last_job_amount_cents` (green)
- [x] 5. API: repo `findAnswer` maps `lastJobAmountCents`, ports and use case return
      `CustomerLookup` (green)
- [x] 6. App: `formatMoney` `trimZeroCents`, `customerChipText`, `CustomerCard` uses it, i18n key
      `newJob.lastAmount` (green)
- [ ] 7. `pnpm verify` green, reviewers, retro, PR ready
