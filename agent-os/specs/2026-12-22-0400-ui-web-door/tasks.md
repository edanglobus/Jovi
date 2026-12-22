# Tasks: web UI door `@jovi/ui/web` (B341)

Status: approved
Spec approved by: Edan (UI shift v4 spec, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red: `packages/ui` vitest (`test` script, `vitest.config.ts`), door and wiring tests,
      `apps/web` coexist test, `scripts/ui-fence-lint.test.mjs`
- [x] 3. Green: deps (`tailwindcss`, `tailwind-merge`, `clsx`, `@jovi/tokens` in `@jovi/ui`;
      `@jovi/ui`, `@tailwindcss/vite` in `@jovi/web`), `src/web/index.ts`, `cn.ts`,
      `styles.css`, `components.json`, `vite.config.ts`, `main.tsx`
- [x] 4. Fence: `biome.json` overrides, `scripts/lint/no-raw-hex.grit`, `inline-style.grit`;
      depcruise: web may use `packages/ui/src/web/` only, the web door imports no native code
- [x] 5. Docs: `packages/ui/AGENTS.md`, `apps/web/AGENTS.md`, `standards/web/app.md`,
      `architecture.md` if it lists the doors
- [ ] 6. `pnpm verify` green, web build checked, PR body filled
