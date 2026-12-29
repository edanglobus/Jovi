---

name: design-sync
description: Use when the Figma design changed, to re-export screens into design/ (per section PNGs, READMEs, INDEX, manifest).
---

# Design sync

Only approved mobile and web sections are synced; the design system is exported every time. See
"Figma first, then the repo" in `design/README.md`.

Figma file `Zn91RbDfi7swH1Nbhb93Hk`. Export whole sections, never one call per screen.

**Pages 02 Mobile and 03 Web were deleted on 2026-12-29** (Edan). Don't run the script below for them: with no sections it
removes their folders here. New screens are on page `481:36`; their pictures go to `design/v4/<name>/` by hand.

1. `create_session`, then `get_metadata` for pages 02 Mobile `15:158`, 03 Web `0:1` and
   01 Design System `10:196`. Big results are saved to a file: take the canvas XML out with `jq`
   and save it as `app.xml`, `web.xml`, `comp.xml` in a temp folder. Fetch metadata **after** the
   last Figma edit: the script stops when an export and its metadata disagree in size
2. For each changed **approved** section (name ends `· approved YYYY-MM-DD`): `download_assets`
   with `defaultScale: 2`, save as `sec/<node id with _>.png` (e.g. `sec/40_400.png`). Exports
   have 40 px (1x) padding; the script knows it
3. Each design system section: `download_assets` at scale 1 into `comp/<node>.png`. Page 07
   Workflow Map (`163:36`) at scale 1 as `workflow-map.png`
4. `python3 scripts/design-export.py <temp folder> design` (needs Pillow). It crops every frame of
   at least 300 x 300 named `<Platform> / <Flow> / <Screen> / <State>`, reads notes from
   `NEW tag · <frame>` and `<…> notes / <state>` frames, writes per-section READMEs, `INDEX.md`
   and `manifest.json`, and removes folders no section uses any more. Phone screens stay 2x, web
   screens are saved at 1x. Sections without the marker keep their last sync
5. `pnpm format` (Biome formats the generated Markdown), look at two or three crops to check
   nothing is cut. Commit as `docs(design): sync figma <date>`
6. Edit by hand when they change: `design/README.md` (which section to read), `design/tokens.md`
   (Figma variables, text styles, effects) and `design/workflow/README.md` (page 07 and its
   questions)
7. Figma variables changed? Open a separate code PR that updates `packages/ui/src/tokens.ts` with
   the Figma names (code rules apply, not this docs PR)
