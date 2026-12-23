# Tasks: cap invoice emails per customer address (B455)

Status: draft
Spec approved by: not yet. The autopilot run approves it, or asks Edan. It extends the B410 limits;
the number 10 is our pick, Edan was not asked

- [x] 1. Spec
- [ ] 2. Red, database: `invoice_pdf.sql`; add the function to the list in `business_isolation.sql`
- [ ] 3. Red, API: `invoice-files.db.test.ts`; give the B410 "30 emails" test different addresses
- [ ] 4. Migration: `documents.invoice_inbox` with its grants
- [ ] 5. `email-limits.ts` takes the business and the hash; `countEmail` in `invoices.repo.ts` reads it
- [ ] 6. Contract text, `pnpm contract`; a line in `supabase/AGENTS.md`
- [ ] 7. Reviews, `pnpm verify`, `pnpm test:db`, retro
