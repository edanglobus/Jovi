# Tasks: Web Reports tech pay (B235)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Every acceptance line traces to `reference/v0-acceptance.md` (F4, F9/F12), `product-spec.md`
(F4, F5, F9, F12, 8.6), Edan's decision on issue #220, or the approved design 07.

- [x] 1. Save spec documentation; contract `getTechPay` and `exportTechPay` in
      `packages/shared/src/contract/analytics.ts`, exported from `@jovi/shared`
- [x] 2. Failing tests (red): add both routes to `analyticsRoutes`, `pnpm contract`
      (`openapi.yaml`); contract parse tests; SQL test of `analytics.tech_pay_of` (split, loss,
      cancel, month edge, correction, order, business isolation, live permission); route tests
      for both routes (403, 404, file sheet and audit row); web `tech-pay.ts`, `TechPayCard`
      with `renderToString`, export hook
- [x] 3. Migration: `analytics.tech_pay_of` and its door function (definer, `search_path = ''`,
      grant to `jovi_api` only), no table change
- [x] 4. API: `TechPayRepo` port and repo, `get-tech-pay.ts`, `export-tech-pay.ts`, routes in
      `tech-pay.routes.ts` (own file, so its test sits next to it), wired in the module door
- [x] 5. Web: `tech-pay.ts`, `api.ts`, `hooks/use-tech-pay.ts`, `components/TechPayCard.tsx` on
      the insights page, words in `src/i18n/en.ts`
- [x] 6. Docs: `apps/web/AGENTS.md` / `apps/api` notes if a pattern changes
- [ ] 7. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer,
      db-reviewer), retro, PR ready
