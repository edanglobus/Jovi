# Tasks: web primitives per Figma Components v4 (B342)

Status: approved
Spec approved by: Edan (UI shift v4 spec, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red: tests for every acceptance line
- [x] 3. Deps through pnpm (`@base-ui/react`; dev `@tailwindcss/vite`, `happy-dom`), lockfile
      only the new lines, `--frozen-lockfile` passes
- [x] 4. Tokens: new semantic names and contrast pairs, `pnpm --filter @jovi/tokens tokens`
- [x] 5. Seven primitives in `src/web/`, exported from the door
- [x] 6. Stories, Storybook Tailwind, desktop Playwright project, baselines looked at by eye
- [x] 7. Docs (`packages/ui/AGENTS.md` prop list), `pnpm verify` green, PR body filled
