# @jovi/ui

Shared React Native components for the Jovi design system. It re-exports the design tokens
from `@jovi/shared`.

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
