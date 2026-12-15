# Tasks: Web Team page (B103, W7, first slice)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to product spec 8.6, F18 and section 6, v0-acceptance F18 and
F4, ADR 0020 point 7, the approved designs `design/web/new-business-setup-team-and-roles/` and
`design/web/settings/` (2026-12-13), and the B08, B29, B110, B111, B114 specs. Parts with no API
(roles, last active, other businesses #231, SMS) are out of scope. No API, contract or database
change. Settings (business details, default split, job types) is a follow-up row.

- [x] 1. Spec: shape, acceptance, standards, references
- [ ] 2. Red (`test-writer`): `team.test.ts` (rows, counts, status and share text, form checks,
      error messages), `api.test.ts` (calls and bodies), `invite-link.test.ts` in shared,
      `pages/team-page.dom.test.tsx` (invite, link, resend, cancel, drawer, disable, enable,
      share, permissions)
- [ ] 3. Green, logic: `inviteLink` in `@jovi/shared`, `team.ts`, `api.ts`
- [ ] 4. Green, UI: `TextField` and `Dialog` role in `src/features/ui`, `phoneText` moved down,
      `TeamTable`, `InviteDialog`, `InviteLink`, `MemberDrawer`, hooks, page, route, i18n keys
- [ ] 5. Fix the stale "Not served yet" comments on `enableMember` and the team list in
      `packages/shared/src/contract/identity.ts` (all are served)
- [ ] 6. Update `apps/web/AGENTS.md` (team line); `pnpm verify` green, reviews, retro, PR ready
