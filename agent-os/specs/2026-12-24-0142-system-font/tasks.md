# Tasks: system font on Apple devices (B365)

Status: approved
Spec approved by: Edan (approved design v4 ui shift spec, derived by autopilot) on 2026-12-24

"Decided by autopilot" in `shape.md` is autopilot's choice, not Edan's words.

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for the acceptance lines (red); change only the old tests named in `shape.md`
- [x] 3. Tokens: `font.sans` as a list, `phone-font.ts` and `phone-font.ios.ts`, the writer, `legacy.ts`; then
      `pnpm --filter @jovi/tokens tokens` and `pnpm --filter @jovi/web tokens` (green)
- [x] 4. Web: `index.html`, `fonts.ts`, `css-variables.ts` and the comment in `fonts.css` (green)
- [x] 5. Phone: `app.json`, `packages/ui/src/styles.css` (green)
- [x] 6. The "Checked by hand" lines, with a plain `FONTCONFIG_FILE`
- [x] 7. Docs: `standards/web/app.md`, `standards/mobile/ui-and-design.md`, `apps/web/AGENTS.md`,
      `apps/mobile/AGENTS.md`, `design/tokens.md`
- [x] 8. `pnpm verify` green, retro done
