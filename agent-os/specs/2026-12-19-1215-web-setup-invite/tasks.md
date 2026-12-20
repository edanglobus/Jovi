# Tasks: Web Setup step 3, invite the first technician (B290)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Write failing tests: the invite page in a DOM test (shows, skip, send body, field lines, one at a time, link, copy, done, errors, no business), step 2 goes to `/setup/invite`, step 1 and 2 subtitles "of 3", i18n keys (red)
- [x] 3. Move down to `features/ui`: `invite.ts` (form types, `checkInvite`, `canSendInvite`, `inviteErrorText`, `sendInvite`) and `InviteLink.tsx`, exported from `index.ts`; team imports them from `../../ui`, its tests move or stay green
- [x] 4. `features/setup`: `hooks/use-setup-invite.ts`, `pages/setup-invite-page.tsx`, `SETUP_INVITE_PATH`, export from `index.ts`; step 2 hook goes to `SETUP_INVITE_PATH`
- [x] 5. Route `src/routes/setup-invite.tsx` under the root (bare), wired in `src/router.ts`
- [x] 6. i18n keys in `src/i18n/en.ts`; step 1 and 2 subtitles "of 3"
- [x] 7. Docs: `apps/web/AGENTS.md` setup, team and ui lines; file headers
- [ ] 8. Finish
  - [x] `pnpm verify` green
  - [x] reviewers
  - [ ] retro done, PR ready
