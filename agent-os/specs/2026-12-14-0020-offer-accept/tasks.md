# Tasks: Offer and accept (B13)

Status: done (PR #62)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `sendOffers`, `assignJob`, `getOffer`, `acceptOffer`, `declineOffer` in
      `packages/shared/src/contract/dispatch.ts`, `jobSchema.techId`, `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration: `dispatch.job_offers`, jobs doors,
      dispatch functions, tech read policy (green); B05 fixtures and API role allowlist
- [x] 4. Dispatch use cases, repo and HTTP routes (tests first), wired in `app.ts`
- [x] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
