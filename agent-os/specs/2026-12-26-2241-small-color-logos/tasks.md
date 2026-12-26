# Tasks: logos with few colors print on the invoice PDF (B784)

Status: approved
Spec approved by: Edan (yes to the logo on the invoice PDF, #714; this follow-up and its defaults derived by autopilot) on 2026-12-26
His yes was to the logo itself (2026-12-22). He has not read this spec; the PR says so

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): `pdf.test.ts`; change the "palette of 4 bits" row of the B454 test
- [x] 3. Green: the 8 bit copy in its own file in `integrations/pdf`; `picture.ts` answers the bytes to draw
      or null, and `pdfkit.ts` draws those
- [x] 4. Docs: "Drawn wrong by pdfkit" in the B454 `shape.md`, comments in `picture.ts`
- [ ] 5. `pnpm verify` green, reviews (code, spec, security), retro, PR ready
