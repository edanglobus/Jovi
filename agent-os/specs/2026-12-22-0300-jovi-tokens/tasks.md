# Tasks: `@jovi/tokens` (B338)

Status: approved
Spec approved by: Edan (UI shift v4 spec, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red: tests for every acceptance line in `packages/tokens/src/*.test.ts`; new package
      skeleton (`package.json`, `tsconfig.json`, `vitest.config.ts`, `src/index.ts`) so tests run
- [x] 3. Green: DTCG JSON, writer (`tokens` script), committed `theme.css` and `tokens.ts`,
      `contrast.ts` + `contrast-pairs.ts`, `legacy.ts` (v3 values moved from shared)
- [x] 4. `packages/shared`: depend on `@jovi/tokens` (`workspace:*`, lockfile by `pnpm install`),
      `src/tokens.ts` re-exports legacy + `tokens`; `index.ts` adds `tokens` next to the old line
- [x] 5. Docs: `packages/tokens/AGENTS.md` + `CLAUDE.md`, `packages/shared/AGENTS.md` tokens line,
      `standards/web/app.md` and `mobile/ui-and-design.md` (v4 tokens live in `@jovi/tokens`),
      `agent-os/product/architecture.md` package list
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
