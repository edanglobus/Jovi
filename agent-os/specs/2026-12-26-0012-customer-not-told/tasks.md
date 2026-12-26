# Tasks: the customer got no message (B686)

Status: approved
Spec approved by: Edan, 2026-12-25 (parent spec `2026-12-25-2350-paid-features`, point 10, and its picture; the details are autopilot
defaults, listed in `shape.md`)

- [x] 1. Save spec documentation, the contract field and `openapi.yaml`
- [x] 2. Failing tests: pgTAP, listener, routes, shared words, phone, web (red)
- [x] 3. Migration `20261226190000_customer_not_told.sql`; `business_isolation.sql` fixtures and grants; `supabase/AGENTS.md`
- [x] 4. Listener and `EmailRepo.settleOnTheWay`; `customerNotTold` from the two repos
- [x] 5. Shared: `on-the-way-text.ts`, `firstNameOf` moved down
- [x] 6. Phone card and the second read
- [x] 7. Web panel part
- [ ] 8. `pnpm verify` green, reviews (code, db, security, spec), retro, PR ready
