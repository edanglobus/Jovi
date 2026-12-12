# Learnings

Short, dated lines about surprises: tool quirks, wrong assumptions, things that cost time.
Newest first. When a line proves itself twice, move it into a standard and delete it here.
Format: `- YYYY-MM-DD [area] what happened -> what to do`

## Log

- 2026-12-11 [tooling] Biome 2.6 also formats Markdown (it re-aligns tables). Edit docs with that in
  mind: exact-match edits on table rows break after a format

- 2026-12-12 [ui] Tokens are synced from Figma (colors, space, radius, text styles). Figma's
  get_variable_defs needs a section node id (e.g. 41:309), not the page id
- 2026-12-12 [ui] react-native-web ignores CSS fonts unless the style names the family: every
  `textStyles` entry carries `fontFamily: "Geist"`, and Storybook registers "Geist" in `.storybook/fonts.css`

- 2026-12-11 [mobile] `npx expo install` needs api.expo.dev. In a sandbox with no access, run
  `EXPO_OFFLINE=1 npx expo install <pkg>` to use the versions bundled with the SDK
- 2026-12-11 [tooling] Biome 2.6 renamed `linter.rules.recommended` to `preset`. Run
  `npx biome migrate --write` after a Biome upgrade
- 2026-12-11 [tooling] Turbo sends telemetry. Set `TURBO_TELEMETRY_DISABLED=1` (CI does)
- 2026-12-12 [tooling] dependency-cruiser: `exclude: "dist"` silently hid every npm package (their code is in `dist/`), so rules about npm imports never fired. Anchor excludes to our own folders.
- 2026-12-12 [design] Figma MCP exports add 40 px (1x) padding around a section. `scripts/design-export.py` relies on it.
