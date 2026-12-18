# Tasks: Sign-out warning with unsent changes (B243)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: `features/shell/sign-out-warning.test.ts` (words, flow), `features/tech-job/close-outbox.test.ts` (counts by kind, drop waiting), `photo-outbox.test.ts` (kept file)
- [x] 3. Green, tech-job: `unsentChanges(items)`, queue `dropWaiting()` and `dropUnsent(queue, device)`; hand count and drop to the shell
- [x] 4. Green, shell: `signOutWarning` words, `createSignOutFlow`, `useSignOut`, `SignOutDialog` in `TabScreen`; i18n keys
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
