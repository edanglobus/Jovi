# Learnings

Short, dated lines about surprises: tool quirks, wrong assumptions, things that cost time.
Newest first. When a line proves itself twice, move it into a standard and delete it here.
Format: `- YYYY-MM-DD [area] what happened -> what to do`

## Log

- 2026-12-12 [db] Sandboxes have no Docker daemon, and GitHub/PGXN downloads of pgTAP are blocked.
  `apt-get update && apt-get install postgresql-16-pgtap libtap-parser-sourcehandler-pgtap-perl`
  works; then run `scripts/db-test.sh`
- 2026-12-12 [db] After `set local role authenticated` in a pgTAP test, pgTAP calls fail with
  "function is(...) does not exist" unless the role has usage on schema `extensions` (Supabase
  grants it; the stub does too)
- 2026-12-12 [git] commitlint `subject-case` fails on upper case like `[B01]` in commit and PR
  titles. Write backlog ids lower case (`[b01]`)
- 2026-12-12 [infra] GCS buckets can't have both object versioning and a retention policy. Backups
  use the retention lock only
- 2026-12-12 [infra] registry.terraform.io may be blocked in sandboxes. Lock all platforms with
  `terraform providers lock -fs-mirror=<dir> -platform=linux_amd64 -platform=darwin_arm64 -platform=darwin_amd64`
  from zips checked against the release SHA256SUMS
- 2026-12-12 [tooling] lefthook globs don't match root files unless `glob_matcher: doublestar` is set
- 2026-12-12 [tooling] dependency-cruiser: `exclude: "dist"` silently hid every npm package (their code is in `dist/`), so rules about npm imports never fired. Anchor excludes to our own folders.
- 2026-12-12 [design] Figma MCP exports add 40 px (1x) padding around a section. `scripts/design-export.py` relies on it.
- 2026-12-12 [ui] Tokens are synced from Figma (colors, space, radius, text styles). Figma's
  get_variable_defs needs a section node id (e.g. 41:309), not the page id
- 2026-12-12 [ui] react-native-web ignores CSS fonts unless the style names the family: every
  `textStyles` entry carries `fontFamily: "Geist"`, and Storybook registers "Geist" in `.storybook/fonts.css`

- 2026-12-11 [tooling] Biome 2.6 also formats Markdown (it re-aligns tables). Edit docs with that in
  mind: exact-match edits on table rows break after a format
- 2026-12-11 [mobile] `npx expo install` needs api.expo.dev. In a sandbox with no access, run
  `EXPO_OFFLINE=1 npx expo install <pkg>` to use the versions bundled with the SDK
- 2026-12-11 [tooling] Biome 2.6 renamed `linter.rules.recommended` to `preset`. Run
  `npx biome migrate --write` after a Biome upgrade
- 2026-12-11 [tooling] Turbo sends telemetry. Set `TURBO_TELEMETRY_DISABLED=1` (CI does)
