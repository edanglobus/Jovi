# Tasks: Terms of Service and Privacy Policy pages (B325)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: backlog B325, roadmap "Release basics" (Edan 2026-12-22), `design/v4/login`, B328 spec. **Edan reads `text.md` before
the pilot**, and gives the company name, postal address and state (`LEGAL_DETAILS`).

- [x] 1. Spec and page text
- [x] 2. Failing tests from `acceptance.md` (red)
- [x] 3. `@jovi/shared`: `legal.ts` (pages, `legalUrls`, `LEGAL_DETAILS`), switch on; fix the B328 tests that pin it off
- [x] 4. `@jovi/ui/web`: `TextPage`, `FormPage` foot, stories and pictures
- [x] 5. Web: `features/legal`, routes, gate, auth links
- [x] 6. Phone: `LegalLinks` on Welcome and create account
- [x] 7. API: customer and invite email footers
- [x] 8. Look at it: both pages and create account, wide and 390 px; phone Welcome
- [x] 9. Read `text.md` against the code once more, `AGENTS.md` and standards lines, first load budget, `pnpm verify` green, retro, PR ready
