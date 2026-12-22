# Tasks: one `Icon` on web and phone (B340)

Status: approved
Spec approved by: Edan (UI shift v4 spec, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red: tests for every acceptance line
- [x] 3. Deps through pnpm and `npx expo install` (lockfile: only the new lines,
      `--frozen-lockfile` passes)
- [x] 4. Name map `src/icons/names.ts`, web `src/web/Icon.tsx`, phone `src/components/Icon.tsx`;
      boundaries allow `src/web` -> `src/icons`
- [x] 5. Web screens: re-export from `@jovi/ui/web`, rename `alert` and chevrons, drop `flip`
- [x] 6. Stories and visual baselines; docs (`packages/ui/AGENTS.md`; `apps/web/AGENTS.md`
      needs no change, it names no icon file)
- [x] 7. `pnpm verify` green, PR body filled
