# Tasks: Remove Expo web from apps/mobile (B98)

Status: approved
Spec approved by: Edan (ADR 0016 and backlog row B98, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Write the failing guard test `apps/mobile/src/ios-android-only.test.ts` (red)
- [ ] 3. Delete the `web` script (`package.json`), the `web` block (`app.json`) and `assets/favicon.png`
- [ ] 4. `device-storage.ts`: drop `webStorage` and `Platform`; `deviceStorage = createChunkedStorage(SecureStore)`
- [ ] 5. `supabase-auth-client.ts`: always chunked secure-store storage, always the `AppState` listener; drop `Platform`
- [ ] 6. Comments: `device-storage.ts`, `supabase-auth-client.ts`, `CloseJobScreen.tsx` (`ConfirmParts`)
- [ ] 7. `pnpm verify` green, reviewers (security-reviewer: auth storage), retro done, PR ready
