# Tasks: Tech leaves a business (B116)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to backlog B116, product spec 8.6, v0-acceptance Security
(issue 52 / B117) and Edan's B256, B261 and #333 decisions. Open calls were taken as the
existing turn off behavior (see `shape.md` Decisions); telling the owner is out of scope.

- [x] 1. Spec: shape (contract, decisions), acceptance, standards, references; contract
      `leaveBusiness` in `packages/shared/src/contract/identity.ts` (not yet in `identityRoutes`)
- [ ] 2. Red (`test-writer`): `supabase/tests/tech_leaves_business.sql`, route tests in
      `members.routes.test.ts` and `identity.routes.db.test.ts`; add `leaveBusiness` to
      `identityRoutes`, `pnpm contract`, stage `apps/api/openapi.yaml`
- [ ] 3. Green: migration `20261219097000_tech_leaves_business.sql`
      (`identity.end_sessions_if_no_business`, `identity.disable_member` calling it,
      `identity.leave_business`), `leaveBusiness` in `application/members.ts`, repo and route
- [ ] 4. Docs: `supabase/AGENTS.md` (new doors), glossary "Leave"; `pnpm verify` green,
      reviews, retro, PR ready
