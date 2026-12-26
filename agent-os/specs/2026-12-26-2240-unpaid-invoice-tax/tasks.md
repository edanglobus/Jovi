# Tasks: an unpaid invoice says its own tax

Status: approved
Spec approved by: Edan for the rule "The customer pays amount + tax" (#887, 2026-12-26, `2026-12-26-0900-tax-on-top/shape.md`).
B738 left this part for a later row. The defaults in `shape.md` are the autopilot's, small and easy to change

- [x] 1. Save the spec and the contract field, `pnpm contract`
- [ ] 2. Red: D1 to D3 and P1 to P3 (pgTAP), A1 and A2 (API), W1 to W3 and P4 (web)
- [ ] 3. Migration `20261228150000_unpaid_invoice_tax.sql`
- [ ] 4. Map `tax_cents` in `jobs-to-settle.repo.ts`
- [ ] 5. `taxInAmount` in web `jobs-to-settle.ts`; look at the row at 1280 and 390 px
- [ ] 6. `pnpm verify` green, reviews, retro

Standards: `testing/tdd.md`, `api/http-contract.md`, `global/naming.md`, `supabase/AGENTS.md`.
