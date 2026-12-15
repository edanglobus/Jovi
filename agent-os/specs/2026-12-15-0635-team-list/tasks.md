# Tasks: Team list with pending invites, resend and cancel (B114)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract `listMembers`, `listInvites`, `resendInvite`, `cancelInvite` written in
      `packages/shared/src/contract/identity.ts` and exported from `packages/shared/src/index.ts`.
      Add them to `identityRoutes` with their handlers, then `pnpm contract` and commit
      `apps/api/openapi.yaml`
- [ ] 3. pgTAP `supabase/tests/team_list.sql` from acceptance (red); then migration with
      `identity.team_members`, `identity.pending_invites`, `identity.resend_invite`,
      `identity.cancel_invite` (jovi_api only) and `jobs.open_job_counts` (no grant);
      `business_isolation.sql` lines
- [ ] 4. Identity use cases, repos and HTTP routes (tests first)
- [ ] 5. `permission-matrix.md` row "Manage techs and split percents" names B114; docs,
      `pnpm verify`, reviewers, retro, PR ready
