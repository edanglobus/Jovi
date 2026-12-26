# Tasks: job notes in the web's customer panel (B650)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

Traces: `product-spec.md` F8 ("past jobs, amounts, notes"); access as in B580; refusals as in B566 and B703.

- [x] 1. Spec
- [ ] 2. Red (`test-writer`): the fake takes notes; `customer-panel.dom.test.tsx`, `customers-after-refusal.dom.test.tsx`
- [ ] 3. Green: `customers.ts` (the row's line), `CustomerDrawer.tsx`, `hooks/use-customers.ts` (notes hide after the customer's refusal)
- [ ] 4. `apps/web/AGENTS.md`: notes in the panel
- [ ] 5. Look at the built panel with long notes, wide and at 393 px
- [ ] 6. `pnpm verify` green, reviewers (`security-reviewer` too), retro, PR ready
