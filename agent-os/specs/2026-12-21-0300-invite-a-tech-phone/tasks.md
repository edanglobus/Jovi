# Tasks: Invite a tech from the phone, Invitation screen and Join sheet (B38)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Every line traces to the B130 spec (Edan OK'd choice 1 on 2026-12-18, #210), its ADRs (0010,
0020) or the approved designs. The two design rows that need a product call (inviter name, share
percent) wait on issue #539 and are Out of scope.

- [x] 1. Save spec documentation; `previewInvite` contract written and exported
- [x] 2. Red (`test-writer`): add `previewInvite` to `identityRoutes` and `loginEmail` to
      `teamMemberSchema`, `pnpm contract`, stage `apps/api/openapi.yaml`; tests for every line
      (shared link, API routes and db tests, mobile `.ts` logic and screens); update the old
      `jovi://join?token=` tests in `packages/shared` and `apps/web` to the new format
- [x] 3. Green: shared `inviteLink` and `inviteTokenFrom`
- [x] 4. Green: migration (`join_invite` without phone match, `preview_invite`, team list login
      email), identity repo, use case and routes, preview IP limit
- [x] 5. Green: `features/team` (invite form, share text, Me row, Invitation screen, Join sheet,
      in-memory token), routes `app/team/invite/[businessId].tsx` and `app/join.tsx`, `t()` words; reuse
      `ShareChoices` from `@jovi/ui` once PR #560 merges
- [ ] 6. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
