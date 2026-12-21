# Tasks: invite sends nothing, a tech owns their own business (B313)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21 (every line restates
an approved B130 line, which Edan OKed in #210; no new product decision)

- [x] 1. Save spec documentation
- [x] 2. Route test in `invites.routes.test.ts`: invite sends no SMS and no email (fake DB)
- [x] 3. pgTAP `supabase/tests/invite_and_own_business.sql`: tech of B creates A, owns A, stays tech in B
- [x] 4. Real-DB route tests in `identity.routes.db.test.ts`: invite queues nothing; tech of B
      creates A, token and `GET /v1/me/businesses`; invites in A vs B; B's owner vs A
- [x] 5. Tests pass on today's code. Prove each one can fail (break the behavior locally, see red,
      undo). Any line red on today's code: stop, report, build phase
- [ ] 6. `pnpm verify` green, retro (learnings in the PR body), PR ready
