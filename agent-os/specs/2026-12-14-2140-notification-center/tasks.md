# Tasks: Notification center and settings screens (B74)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

Product questions 1 and 2 in `shape.md` go to a `needs-edan` issue; the build follows F17 and
B21 until he answers.

- [x] 1. Save spec documentation
- [x] 2. Tests (red): `inbox.test.ts`, `settings.test.ts`, `permission.test.ts` in `features/notifications`
- [x] 3. Logic (green): inbox rows, time words, tap target, categories per role, switch change and roll back, banner choice, permission port with the `unavailable` adapter
- [x] 4. Hooks: notifications pages and mark read, settings per business and set, phone permission
- [x] 5. Screens and components: inbox, settings, explainer, banner, Me links; states; i18n
- [x] 6. Routes: `app/notifications/` (stack, inbox, settings, permission), one entry in `app/_layout.tsx`, links in `app/(tabs)/me.tsx`
- [ ] 7. `pnpm verify`, reviewers, retro, PR ready
