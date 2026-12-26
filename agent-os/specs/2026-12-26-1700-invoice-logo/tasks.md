# Tasks: the business logo on the invoice PDF (B454)

Status: approved
Spec approved by: Edan (logo on the invoice PDF: ADR 0015, #714; a retry may read the replaced logo: his answer of
2026-12-26 on #795, recorded in #976 and backlog row B454). The details are autopilot defaults, `shape.md` Decisions

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): `pdf.test.ts`, `storage.test.ts`, `invoice-files.test.ts`, `invoice-files.db.test.ts`,
      pgTAP `supabase/tests/invoice_logo.sql`; the new function in the lists `business_isolation.sql` checks
- [x] 3. Green: migration `20261227230000_invoice_logo.sql` with `files.logo_for_invoice` only. Check first that
      nothing newer landed
- [x] 4. Green: `LogoReader.read` in `integrations/storage` (Supabase, fake, off)
- [x] 5. Green: logo and picture check in `integrations/pdf`, fake too (same document and logo, same bytes)
- [x] 6. Green: files door `readInvoiceLogo`, `email-invoice.ts`, wiring in `app.ts`
- [x] 7. Docs: ADR 0015 and `database/rls.md` (replaced logo, bytes read, second place that gets the reader),
      `supabase/AGENTS.md` (definer list), `infra/README.md` (no key: invoices without a logo), code comments that
      say the reader is only for the logo link
- [ ] 8. `pnpm verify` and `pnpm test:db` green, reviews (code, spec, security, db), retro, PR ready
