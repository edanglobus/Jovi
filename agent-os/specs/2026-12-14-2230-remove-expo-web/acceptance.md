# Acceptance: Remove Expo web from apps/mobile (B98)

Each line becomes one test with the same words. Tests are written before code.

## iOS and Android only

- [ ] Given `apps/mobile/app.json`, then it has no `web` block
- [ ] Given `apps/mobile/package.json`, then it has no `web` script and no `react-native-web` or `react-dom` dependency
- [ ] Given the `apps/mobile/src` source files, then none checks `Platform.OS === "web"` or `Platform.OS !== "web"`
- [ ] Given the `apps/mobile/src` source files, then none reads `sessionStorage` or `localStorage`
- [ ] Given `device-storage.ts`, then `deviceStorage` is the chunked secure-store (job draft and close outbox stay in the keychain or keystore)
- [ ] Given `supabase-auth-client.ts`, then the session storage is always the chunked secure-store and token refresh always follows `AppState`

## Permissions

- No change (no test): no route, permission or session rule changes (the phone already used secure-store)

## Out of scope

- `packages/ui` Storybook and visual tests keep `react-native-web` and `react-dom`
- Replacing the inline parts confirm with `Alert`
- Rewriting done specs' "owner web build" notes (ADR 0016 already marks them as no longer applying)
