# Tasks: logos with few colors print on the invoice PDF (B784)

Status: draft
Spec approved by: not recorded yet. Follow-up of B454, whose spec Edan approved; V0 acceptance does not
name logos, so the autopilot's "derived" approval does not fit

- [x] 1. Save spec documentation
- [ ] 2. Red (`test-writer`): `pdf.test.ts`; change the "palette of 4 bits" row of the B454 test
- [ ] 3. Green: the 8 bit copy in its own file in `integrations/pdf`; `picture.ts` answers the bytes to draw
      or null, and `pdfkit.ts` draws those
- [ ] 4. Docs: "Drawn wrong by pdfkit" in the B454 `shape.md`, comments in `picture.ts`
- [ ] 5. `pnpm verify` green, reviews (code, spec, security), retro, PR ready
