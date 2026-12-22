# @jovi/ui

Shared React Native components for the Jovi design system. It re-exports the design tokens
from `@jovi/shared`.

## Web door `@jovi/ui/web` (`src/web/`, ADR 0022, B341)

- The owner web's UI: Tailwind v4 + shadcn on Base UI (+ TanStack Table, Lucide later), restyled
  to v4. `src/web/index.ts` is the door; `styles.css` is the one stylesheet the web imports
  (`@jovi/tokens/theme.css`, no preflight, scans only `src/web`). `cn` joins classes and knows
  the v4 text and radius names (a new name in `theme.css` fails `cn.test.ts` until `cn` knows it)
- Never import React Native, Expo or the native components here (`pnpm boundaries`), and the
  native side never imports `src/web`
- shadcn CLI: run it in `packages/ui` (`components.json`: `base-vega`, RTL, Lucide, no CSS
  variables written). It writes `@/web/...` imports: make them relative before commit (the
  web's Vite does not know `@/`; `door.test.ts` fails on them), and swap stock colors for v4
  semantic classes (`bg-bg-surface`, `text-text-primary`)
- `pnpm --filter @jovi/ui test` runs the web door's vitest tests and the phone `Icon` test, which
  renders through react-native-web (`vitest.config.ts` aliases `react-native` and picks `.web.js`)

## Icons (B340)

- One name map, `src/icons/names.ts` (plain TypeScript, the only folder both doors import): name
  -> Lucide file, plus `mirror` for icons that turn in right-to-left. `Icon` has the same names
  and props (`name`, `size` 20, `color`) on `@jovi/ui` (`lucide-react-native`) and
  `@jovi/ui/web` (`lucide-react`)
- New name: one line in `names.ts` and one import in each `Icon.tsx`, from the icon's own file
  (`lucide-react/icons/<file>`, the canonical file, not an alias). Never the package root:
  Metro does not tree-shake. `names.test.ts` checks both doors and builds the web one
- Storybook aliases `@react-native/assets-registry/registry` (imported by react-native-svg's web
  build, gone in RN 0.88) to react-native-web's registry (`.storybook/main.ts`)

- Names match the Figma library "Components · Jovi design system" exactly
- Tokens live in `packages/shared/src/tokens.ts` (ADR 0016); `src/tokens.ts` only re-exports
  them, so components keep `../tokens`. Never add a value here
- Every component gets a story next to it (`<Name>.stories.tsx`) with `parameters.design` set to
  its Figma node, and its Figma picture is in `design/components/`
- `pnpm storybook` to look at it; `pnpm build-storybook && pnpm test:visual` screenshots every
  story and compares it to `visual/__screenshots__` (CI job `visual`). Change a baseline only for
  an intended visual change: `pnpm test:visual --update-snapshots`, and say so in the PR. A new
  baseline made locally can fail CI on text anti-aliasing: take `*-actual.png` from the failed
  run's `visual-report` artifact (`gh api .../actions/artifacts/<id>/zip`) as the baseline
- One component per file, exported through `src/index.ts`
- Standards: `@agent-os/standards/mobile/components.md`, `@agent-os/standards/mobile/ui-and-design.md`
