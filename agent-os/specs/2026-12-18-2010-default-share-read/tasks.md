# Tasks: Read the business default share (B254)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to product spec 8.6 (owner manages techs and split percents)
and its data model (`businesses`: default split), v0-acceptance F4 (whole percents), the HTTP
contract standard (400/403/404) and the approved design
`design/web/new-team-actions-job-money-insights-and-log-in-web/` (Member drawer "Business
default" with its percent). Small UX choice made: no number while the read is pending or failed.

- [x] 1. Spec: shape, acceptance, standards, references; contract `getBusinessSplit` written
- [ ] 2. Red (`test-writer`): add `getBusinessSplit` to `identityRoutes`, `pnpm contract`; tests in
      `supabase/tests/split_percents.sql` (or a new `business_split.sql`) and
      `business_isolation.sql`, `split-percents.repo.test.ts`, `split-percents.routes.test.ts`,
      application test, web `api.test.ts`, `components/MemberDrawer.dom.test.tsx`
- [ ] 3. Green: migration `identity.business_split`, repo, application, route; web `readSplit`,
      `use-member.ts`; remove `businessDefault` guess
- [ ] 4. `apps/web/AGENTS.md` team line if it names the guess; `pnpm verify` green, reviews, PR ready
