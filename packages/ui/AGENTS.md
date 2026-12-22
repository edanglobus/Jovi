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
- `pnpm --filter @jovi/ui test` runs the web door's vitest tests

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
