# Tasks: every job notice opens its job on the web (B694)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

- [x] 1. Spec
- [x] 2. Red: `apps/web/src/features/shell/job-notices.dom.test.tsx`; `job-added-notice.dom.test.tsx` stays as it is
- [x] 3. Green: `rowHref` in `notifications.ts`; the comment in `NotificationRow.tsx`
- [x] 4. `apps/web/AGENTS.md`: the notifications line
- [x] 5. Build, measure the first load with `scripts/web-bundle.mjs`: 345,617 bytes before, 345,627 after (+10)
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
