# Tasks: an estimate email that failed, or went to an old address (B532)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

- [x] 1. Spec; two fields and `resendEstimate` in the contract, the fields answered null and false for now
- [ ] 2. Red, SQL: `estimate_email_failed.sql`; `business_isolation.sql` list
- [ ] 3. Red, contract and words: `resendEstimate` in `estimateRoutes`, the category (settings count, web, phone, push), `pnpm contract`
- [ ] 4. Red, API: `estimate-email.test.ts`, `estimates.routes.db.test.ts`, `estimate.page.db.test.ts`, `app.test.ts` handler list
- [ ] 5. Red, web: `estimate-email.dom.test.tsx`, drawer card, `estimate-form.test.ts` (`resend`)
- [ ] 6. Migration `20261224050000_estimate_email_failed.sql`
- [ ] 7. API: resend use case and route, listener settles, queue kind and handler, fields from the row
- [ ] 8. Web banner, card, hook; words; phone `tapAction`
- [ ] 9. Docs: `architecture.md`, `supabase/AGENTS.md`, F17 owner list in `product-spec.md`, B533's known limit points here
- [ ] 10. Reviews (code, spec, security, db), `pnpm verify`, `pnpm test:db`, retro, PR ready
