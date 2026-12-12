# @jovi/ui

Design tokens and shared React Native components for the Jovi design system.

- Names match the Figma library "Components · Jovi design system" exactly
- `src/tokens.ts` mirrors the Figma variables (synced 2026-12-12). Change a value only together
  with Figma
- Every component gets a story next to it (`<Name>.stories.tsx`) with `parameters.design` set to
  its Figma node, and its Figma picture is in `design/components/`
- `pnpm storybook` to look at it; `pnpm build-storybook && pnpm test:visual` screenshots every
  story and compares it to `visual/__screenshots__` (CI job `visual`). Change a baseline only for
  an intended visual change: `pnpm test:visual --update-snapshots`, and say so in the PR
- One component per file, exported through `src/index.ts`
- Standards: `@agent-os/standards/mobile/components.md`, `@agent-os/standards/mobile/ui-and-design.md`
