# Spike report: UI v4 (B337)

Run on 2026-12-22 by autopilot (run ca2c47f2) on Linux, in a throwaway copy of the repo at
`/tmp/b337-spike` (`git archive HEAD` of `bc2236bb`, then `pnpm install --frozen-lockfile`).
Nothing from the copy is committed: `apps/mobile`, `apps/web/src` and `packages/ui` are unchanged
in this PR. Base versions in the copy: Expo SDK 58 (`expo` 58.1.2), React Native 0.88.2,
`expo-router` 58.0.35, `react-native-screens` 4.31.0, React 19.3.0, Vite 8.4.2.

What a Linux box can't check: how a screen looks and feels on a real phone, and an iOS native
build (no Xcode). Every verdict below is from bundles and generated native files only.

Summary: Uniwind free `pass`, one theme.css `pass`, sheet pick `needs phone` (picked below), Inter embed `pass`.

## Spike: Uniwind free

Verdict: pass
Reason: with the free `uniwind` 1.14.1 and `tailwindcss` 4.3.5 on Expo SDK 58 / RN 0.88.2, a test
screen using `className="bg-brand rounded-card p-card"` and `className="text-ink"` bundles for iOS
and Android (Hermes bytecode, 5.6 MB each). Both bundles hold the theme's hex values (`#2f5fe8`,
`#13161c`, `#f6f4ef`); the plain JS export shows Uniwind compiled them to
`"--color-brand":t=>"#2f5fe8"` and `px` to plain numbers (`"--spacing-card":t=>18`), with each class
as a style entry (`"p-card"` -> `padding` from `--spacing-card`). No runtime CSS parser.
Watch: the screen was not opened on a phone (bundle check only, as the spec asks).
Versions: uniwind 1.14.1 (MIT, the free package, not Pro); tailwindcss 4.3.5; expo 58.1.2 (SDK 58); react-native 0.88.2
Commands:

```bash
cd /tmp/b337-spike/apps/mobile
pnpm add uniwind@1.14.1 tailwindcss@4.3.5
# metro.config.js: withUniwindConfig(getDefaultConfig(__dirname), { cssEntryFile: "./src/global.css" })
# src/global.css: @import "tailwindcss"; @import "uniwind"; @import "../../../theme/theme.css";
# src/app/_layout.tsx imports ../global.css; src/app/spike.tsx uses className
npx expo export --platform ios --platform android --output-dir /tmp/b337-spike/out-uniwind
grep -a -o '#2f5fe8' /tmp/b337-spike/out-uniwind/_expo/static/js/{ios,android}/*.hbc
npx expo export --platform android --no-bytecode --output-dir /tmp/b337-spike/out-uniwind-js
```

## Spike: One theme.css

Verdict: pass
Reason: one file, `/tmp/b337-spike/theme/theme.css`, with a Tailwind v4 `@theme` block (hex and px
only; `--*: initial` drops Tailwind's oklch and rem defaults; `--spacing: 4px`) feeds both builds.
`vite build` of the copied web (with `@tailwindcss/vite` 4.3.5) writes `--color-brand:#2f5fe8`,
`--color-ink:#13161c`, `--color-paper:#f6f4ef`, `--spacing-card:18px`, `--radius-card:14px`, and
0 `oklch` and 0 `rem` in its CSS. `expo export` (iOS and Android) holds the same values:
`#2f5fe8`, `#13161c`, `#f6f4ef`, 18, 14 and spacing 4.
Watch: the web's current `src/styles/tokens.css` also sets `--color-ink` (`#111114`) outside any
CSS layer, and unlayered CSS beats Tailwind's `@layer theme`, so on the web the old value wins.
When `theme.css` lands (B338+), it must replace `tokens.css` names, not sit next to them.
Versions: tailwindcss 4.3.5; @tailwindcss/vite 4.3.5; vite 8.4.2; uniwind 1.14.1; expo 58.1.2
Commands:

```bash
cd /tmp/b337-spike/apps/web
pnpm add -D @tailwindcss/vite@4.3.5 tailwindcss@4.3.5
# vite.config.ts: plugins [tailwindcss(), react(), ...]; src/spike.css imports tailwindcss and theme.css
npx vite build
grep -o -- '--[a-z-]*:[^;}]*' dist/assets/*.css | sort -u
cd ../mobile
npx expo export --platform ios --platform android --no-bytecode --output-dir /tmp/b337-spike/out-theme
```

If this or the Uniwind spike had failed, B349-B354 would use the `tokens.ts` + `StyleSheet`
fallback and no row is blocked. Both passed, so the fallback is not needed.

## Spike: Sheet pick

Verdict: needs phone
Reason: all four options bundle together in one `expo export` for iOS and Android on RN 0.88 with
Reanimated 4 (7.2 MB / 7.3 MB Hermes bundles, every sheet's code found in them). The pick is on
fit and cost: Expo Router `formSheet` adds nothing, is native on both platforms and gives Cancel on
the left through the normal screen header. How each sheet feels (drag, keyboard, Android grabber)
can only be judged on a real phone.

| Option                                                            | Peer deps on RN 0.88 + Reanimated 4                                                                                                                                   | Bundles in the export | Detents + grabber                                                          | Cancel on the left                  | New deps                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------ |
| Expo Router `formSheet` (react-native-screens 4.31.0)             | ok: no Reanimated needed; peers react and react-native `*`                                                                                                            | yes (iOS + Android)   | `sheetAllowedDetents` (Android up to 3); `sheetGrabberVisible` is iOS only | yes: native header `headerLeft`     | 0                                                |
| `@gorhom/bottom-sheet` 5.2.14                                     | ok: reanimated `>=4.0.0-` (4.7.1), gesture-handler `>=2.16.1` (3.3.0); worklets 0.13.3 asks for `@react-native/metro-config`, pnpm picked 0.89.0, so pin it to 0.88.2 | yes (iOS + Android)   | `snapPoints`; handle drawn in JS                                           | own header row in the sheet content | 4 (sheet, reanimated, worklets, gesture-handler) |
| TrueSheet (`@lodev09/react-native-true-sheet` 4.2.3)              | ok: react-native `>=0.82`, reanimated `>=4.1` optional; pulls `react-dom` 19.3.1 as a peer, which wants react `^19.3.1` (app has 19.3.0)                              | yes (iOS + Android)   | `detents` + `grabber`, native on both                                      | `header` prop                       | 1 (plus a native rebuild)                        |
| `@expo/ui` 58.2.0 BottomSheet (`@expo/ui/community/bottom-sheet`) | ok: peers `*`, worklets optional; same `react-dom` 19.3.1 peer warning as TrueSheet                                                                                   | yes (iOS + Android)   | `snapPoints` to native detents; drag indicator iOS, handle Android         | own header row in the sheet content | 1 (plus a native rebuild)                        |

Pick: Expo Router `formSheet` (zero new dependencies, native detents and grabber, Cancel through the screen header)

Reanimated 4 here is `react-native-reanimated` 4.7.1 with `react-native-worklets` 0.13.3, the
versions `npx expo install` picks for SDK 58 (peer `react-native` 0.86 - 0.88).
Versions: react-native-screens 4.31.0; @gorhom/bottom-sheet 5.2.14; @lodev09/react-native-true-sheet 4.2.3; @expo/ui 58.2.0; react-native-reanimated 4.7.1; react-native-worklets 0.13.3; react-native-gesture-handler 3.3.0
Commands:

```bash
cd /tmp/b337-spike/apps/mobile
npx expo install react-native-reanimated react-native-worklets react-native-gesture-handler @expo/ui
pnpm add @gorhom/bottom-sheet@5.2.14 @lodev09/react-native-true-sheet@4.2.3
# src/app/sheet-spike/: one screen with all four sheets, a formSheet route with headerLeft Cancel
npx expo export --platform ios --platform android --output-dir /tmp/b337-spike/out-sheets
```

## Spike: Inter embed

Verdict: pass
Reason: with the `expo-font` config plugin listing four Inter files, `expo prebuild` copies
`Inter_400Regular.ttf`, `Inter_500Medium.ttf`, `Inter_600SemiBold.ttf` and `Inter_700Bold.ttf`
into Android `android/app/src/main/assets/fonts`, and iOS `ios/Jovi/Info.plist` `UIAppFonts` lists
the same four (also added to the Xcode project's Resources). No runtime font load needed.
Watch: on Android the family name is the file name (`Inter_400Regular`), so `@jovi/ui` font
tokens must use those names; check on a phone that iOS picks the right weight.
Versions: expo-font 58.0.12; @expo-google-fonts/inter 0.4.3 (Inter .ttf files); expo 58.1.2
Commands:

```bash
cd /tmp/b337-spike/apps/mobile
npx expo install expo-font
pnpm add @expo-google-fonts/inter@0.4.3
# app.json plugins: ["expo-font", { "fonts": ["./node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf", ...] }]
npx expo prebuild --no-install --clean
ls android/app/src/main/assets/fonts
plutil -p ios/Jovi/Info.plist  # read with Python plistlib on Linux: UIAppFonts
```
