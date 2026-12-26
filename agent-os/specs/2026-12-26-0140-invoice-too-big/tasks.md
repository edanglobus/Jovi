# Tasks: an invoice PDF over 1 MB fails at once (B704, B705)

Status: done
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26. Source: product spec F16, "a PDF
invoice", and backlog rows B704 and B705

- [x] 1. Spec
- [x] 2. Red: `pdf.test.ts`, `invoice-files.test.ts`
- [x] 3. Green: `PdfTooBig` in the pdf port, `email-invoice.ts`
- [x] 4. B705: Postgres and Node with a moved clock (`libfaketime`). Started at 00:00:12 UTC the 2 tests of #911
      failed with 00:01:20. After the change all 24 pass, started at 00:00:12, 00:20, 12:00, 23:31:30 and 23:59:45
- [x] 5. `pnpm verify` and the db tests of `documents` and the email cap green
