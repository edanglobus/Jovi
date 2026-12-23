# Tasks: invoice PDF shows the logo and says paid (B454, B452, light F16)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

The logo in the PDF: approved by Edan on 2026-12-22, recorded on issue #714 (ADR 0015).

- [x] 1. Save spec documentation; new words for `resendInvoice` in the contract, `openapi.yaml` made again
- [ ] 2. Red (`test-writer`): pgTAP `supabase/tests/invoice_paid_copy_logo.sql` (queue item keys,
      `files.logo_for_invoice`), tests of the reader (`storage.test.ts`), the PDF writer
      (`pdf.test.ts`, a real small PNG and JPG made in the test) and the handler (`invoice-files*.test.ts`).
      One B410 test is replaced because its rule changed: "Given an invoice marked paid after the send,
      when it is resent, then the email says it is marked paid and that the PDF is as it was sent".
      It lives on as the "queued before this shipped" line. Change no other existing test's meaning
- [ ] 3. Green: migration `20261223225000_invoice_paid_copy_logo.sql`
- [ ] 4. Green: `LogoReader.read` in `integrations/storage` (Supabase, fake, off); files door
      `readInvoiceLogo`
- [ ] 5. Green: logo in `integrations/pdf` (`document.logo` bytes or null; `printable` must not walk the
      bytes), picture check with a hard unpack limit, answer says why a logo was left out
- [ ] 6. Green: `paidMark` in `queue-kinds.ts` (optional), paid copy and logo in `email-invoice.ts` and
      `invoice-document.ts`; wire the door in `app.ts`
- [ ] 7. Docs: ADR 0015 and `standards/database/rls.md` (which logo, the no-caller function, bytes read),
      `supabase/AGENTS.md`, comments that say the reader only signs or is for the logo link only
- [ ] 8. `pnpm verify` green, reviews (code, spec, security, db), retro, PR ready
