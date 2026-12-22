# Shape: one `Icon` on web and phone (B340)

Backlog row B340. Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved; Icons
line in its `shape.md`), ADR 0022, design `design/v4/components.png` ("Lucide, 24 grid, 2 px
stroke, shown at 20 px. One family on web and phone"). Needs B338 (tokens) and B341 (web door).

## Today: two icon sets

- **Web**: `apps/web/src/features/ui/Icon.tsx`, 24 hand-written SVG paths (1.75 stroke), prop
  `flip` mirrors chevrons in right-to-left through `[data-flip]:dir(rtl)` in `ui.css`
- **Phone**: `packages/ui/src/components/Icon.tsx`, 6 glyphs drawn with `View` borders
  (`chevron-back`, `chevron-forward`, `bookmark`, `info`, `undo`, `warning`), turned by hand
  in right-to-left

## What we build

- **One name map** `packages/ui/src/icons/names.ts`: plain TypeScript, no React, no React Native,
  so both doors may import it (the only shared folder of `packages/ui`; boundaries allow
  `src/web` to import `src/icons`). Each name gives the Lucide file name and `mirror` (turn it
  in right-to-left). Also exports `IconName`, `IconProps` (`name`, `size?`, `color?`) and
  `ICON_SIZE` (20). Only names a screen uses are mapped; a new name is one line plus one import
  per door
- **Names** (24): `home`, `calendar`, `list`, `users`, `user`, `wallet`, `chart`, `settings`,
  `chevron-back`, `chevron-forward`, `info`, `warning`, `check`, `wifi-off`, `x`, `plus`,
  `minus`, `search`, `sliders`, `download`, `bell`, `sparkle`, `bookmark`, `undo`.
  `chevron-back`, `chevron-forward` and `undo` mirror in right-to-left
- **Web** `packages/ui/src/web/Icon.tsx`, exported from `@jovi/ui/web` with `IconName`,
  `IconProps`: `lucide-react`, `aria-hidden`, color defaults to `currentColor`; mirror is the
  Tailwind class `rtl:-scale-x-100`
- **Phone** `packages/ui/src/components/Icon.tsx`, same export names from `@jovi/ui`:
  `lucide-react-native` on `react-native-svg`, color defaults to `colors.ink`; mirror is
  `scaleX: -1` when `I18nManager.isRTL`. `IconButton` keeps working with the new names
- **Tree-shaking**: each door imports every icon from its own file
  (`lucide-react/icons/house`), never the package root or `import *`. Metro (the phone) does
  not tree-shake, so the root import would ship all ~1,900 icons. A test builds the web door
  with Vite and counts the icons in the output
- **Packages**: `lucide-react`, `lucide-react-native` in `@jovi/ui`; `react-native-svg`
  (`npx expo install` picks 15.16.0 for SDK 58) in `apps/mobile` (native module, autolinked)
  and as an optional peer plus dev dependency of `@jovi/ui` (Storybook)

## Renames in screens (same meaning)

- Web `alert` becomes `warning` (same triangle)
- Web `chevron-left` + `flip` becomes `chevron-back`, `chevron-right` + `flip` becomes
  `chevron-forward`; the one row arrow without `flip` (settle-up history) also becomes
  `chevron-forward`, so it now points the right way in right-to-left
- `apps/web/src/features/ui` re-exports `Icon`, `IconName` from `@jovi/ui/web`; its own
  `Icon.tsx` and the `[data-flip]` rule in `ui.css` go. Callers keep `size`
- Look changes: Lucide glyphs, 2 px stroke instead of 1.75 on the web, drawn glyphs on the
  phone. Visual baselines for the Icon, IconButton and Notice stories are refreshed

## Out of scope

Icons not used by a screen today (the rest of the v4 set comes with B342 and B350), native tab
bar SF Symbols / Material Symbols (B351), Figma Icon component set changes, lint ban on `lucide-*`
in apps (B341 has it).

Phone sizes of v4 (umbrella `shape.md`: 22-24 on the phone): the phone `Icon` keeps 20 by
default, and callers keep their sizes, so screens look the same during the swap. The 22-24
default comes with the phone primitives (B350, B351), which change those screens anyway.
