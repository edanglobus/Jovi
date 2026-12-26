# Tasks: an invoice PDF over 1 MB fails at once (B704, B705)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26. Source: product spec F16, "a PDF
invoice", and backlog rows B704 and B705

- [x] 1. Spec
- [ ] 2. Red: `pdf.test.ts`, `invoice-files.test.ts`
- [ ] 3. Green: `PdfTooBig` in the pdf port, `email-invoice.ts`
- [ ] 4. B705: run the file as if it was loaded before midnight (red), pick the midnight 30 minutes ahead (green)
- [ ] 5. `pnpm verify` and the db tests of `documents` and the email cap green, retro, PR
