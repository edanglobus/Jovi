# Tasks: Customers lookup (B09)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-13

- [x] 1. Save spec documentation
- [ ] 2. Contract `lookupCustomer` in `packages/shared/src/contract/customers.ts`, `pnpm contract`
- [ ] 3. pgTAP from acceptance (red), then migration: schema `customers`, `customers.customers`,
      `customers.save_for_job`, `customers.find_by_phone` (green); B05 fixtures and API role allowlist
- [ ] 4. Customers use case, repo and HTTP route (tests first), wired in `app.ts`
- [ ] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
