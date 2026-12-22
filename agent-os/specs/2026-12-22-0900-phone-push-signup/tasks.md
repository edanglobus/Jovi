# Tasks: Phone push sign-up (B359)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Traces: backlog B359, product-spec F17 (permission after explainer, iOS time-sensitive offers,
separate Android channels), approved spec `2026-12-22-1500-real-push` (Out of scope "Phone
side": token on log in and start, remove on log out, channels from `pushChannels`, entitlement)
and `2026-12-14-2140-notification-center` (explainer, `PhonePermission`). Open product
questions stay in needs-edan #634 (not blocking).

- [x] 1. Save spec documentation
- [ ] 2. Dependency: in `apps/mobile`, `npx expo install expo-notifications expo-device` (runs `pnpm add`, SDK 58 versions; never edit `pnpm-lock.yaml` by hand). Commit `package.json` and lockfile with the red tests
- [ ] 3. Red (`test-writer`): `notifications/push-sign-up.test.ts` (channels, save, remove, never logs), `notifications/fake-push-device.ts`, `auth/sign-out.test.ts` (before steps), `notifications/push-config.test.ts` (`app.json`, `package.json`); see them fail
- [ ] 4. `push-device.ts` port, `fake-push-device.ts`, `unavailablePushDevice`
- [ ] 5. `push-sign-up.ts`: `channels`, `signUp`, `beforeSignOut` (3 s cap)
- [ ] 6. `auth/sign-out.ts` `onBeforeSignOut`; export from `app-auth.ts` and the auth door
- [ ] 7. `expo-push-device.ts` (lazy native load, `projectId` from `expo-constants`); `use-phone-permission.ts` uses it; explainer saves the token on yes
- [ ] 8. `hooks/use-push-sign-up.ts` (`AppState` active) run from `app/(tabs)/_layout.tsx`
- [ ] 9. `app.json`: `expo-notifications` plugin, iOS time-sensitive entitlement; `apps/mobile/AGENTS.md` rule line for the push port
- [ ] 10. `pnpm verify` green, reviews, retro, PR ready
