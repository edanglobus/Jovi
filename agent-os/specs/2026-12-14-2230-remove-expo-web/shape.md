# Shape: Remove Expo web from apps/mobile (B98)

## Scope

ADR 0016: `apps/mobile` is iOS and Android only; "its Expo web bits (`web` script, `app.json`
web block, browser storage branches) are removed in a backlog item". This is that item. No
phone behavior changes: on iOS and Android every removed branch was already dead code.

## Web-only branches found (grep of `apps/mobile`, `packages/shared`, `packages/ui`)

| File                                                           | What                                                                                                                                                                                    | Action                                                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/mobile/package.json`                                     | `"web": "... expo start --web"` script                                                                                                                                                  | delete                                                                                                  |
| `apps/mobile/app.json`                                         | `expo.web` block (`favicon`)                                                                                                                                                            | delete                                                                                                  |
| `apps/mobile/assets/favicon.png`                               | only used by the web block                                                                                                                                                              | delete                                                                                                  |
| `apps/mobile/src/features/auth/device-storage.ts`              | `webStorage` on the tab's `sessionStorage`, picked by `Platform.OS === "web"`. This is the job draft branch: `new-job` draft store and `tech-job` close outbox both use `deviceStorage` | delete; `deviceStorage = createChunkedStorage(SecureStore)`, drop `Platform` import, fix header comment |
| `apps/mobile/src/features/auth/supabase-auth-client.ts`        | `Platform.OS === "web" ? {} : { storage }` and `if (Platform.OS !== "web")` around the `AppState` refresh listener                                                                      | always pass chunked secure-store storage; always add the listener; drop `Platform`; fix comment         |
| `apps/mobile/src/features/tech-job/screens/CloseJobScreen.tsx` | comment "Inline, since Alert does nothing on web"                                                                                                                                       | comment only: say why inline (design, testable). Keep the inline confirm                                |

Not web branches (keep): `Platform.OS === "ios"` in `AuthScreen.tsx`, `NewJobScreen.tsx`
(keyboard) and `JobScreen.tsx` (maps app); `board/hooks/use-app-active.ts` comment (explains
TanStack Query's web focus check, still true on phones).

No `localStorage`, `window`, `document`, `react-dom`, `react-native-web`, `*.web.ts(x)`, metro or
babel config exists in `apps/mobile`. `packages/shared/src/auth` (moved in B97) has no
`Platform` or browser branch for mobile: unchanged.

## Dependencies

- `apps/mobile` has no `react-native-web` or `react-dom` dependency: nothing to drop, no
  lockfile change
- `packages/ui` keeps `react-native-web`, `react-dom` and `@storybook/react-native-web-vite`:
  Storybook (`.storybook/main.ts`) and the visual tests (`visual/stories.spec.ts`) render the
  React Native components on the web through them. Not touched

## Docs

Already say iOS and Android only (updated with ADR 0016): `apps/mobile/AGENTS.md`,
`product/tech-stack.md`, `roadmap.md`, `architecture.md`, `reference/product-spec.md`. Left:
the mobile code comments above, and the done specs' "owner web build" notes, which ADR 0016 already
marks as no longer applying (they keep a pointer note; not rewritten). Learnings about
react-native-web in Storybook stay true.

## Test

`apps/mobile` tests are pure TS in node; `device-storage.ts` and the Supabase adapter import
React Native and Expo, so a guard test reads files instead: `apps/mobile/src/features/auth/ios-android-only.test.ts`
(fs + JSON parse; no React Native import).

## API routes

None. No contract change.

## Touches

`apps/mobile/app.json`, `apps/mobile/package.json`, `apps/mobile/assets`,
`apps/mobile/src/features/auth`, `apps/mobile/src/features/tech-job` (comment only),
`apps/mobile/src/features/auth` (guard test). No tables.

## Out of scope

- `packages/ui` Storybook and visual tests (they need react-native-web)
- Swapping the inline parts confirm for `Alert` (behavior change, needs design)
- Rewriting done specs' history notes
