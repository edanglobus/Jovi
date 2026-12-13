---

name: design-sync
description: Use when the Figma design changed, to re-export screens into design/ (per feature PNGs, READMEs, manifest).
---

# Design sync

Only approved app and web sections are synced; the Components page is exported every time. See
"Figma first, then the repo" in `design/README.md`.

Figma file `Zn91RbDfi7swH1Nbhb93Hk`. The Figma seat has few MCP calls a month: export whole
sections, never one call per screen.

1. `create_session`, then `get_metadata` for each page you need (App `15:158`, Web `0:1`,
   Components `10:196`). Save the XML text as `app.xml`, `web.xml`, `comp.xml` in a temp folder
2. Read the section names in the metadata first. Only for changed **approved** sections (name ends
   with `· approved YYYY-MM-DD`):
   `download_assets` with `defaultScale: 2`, save as `sec-<node id with _>.png`
   (e.g. `sec-40_305.png`). Exports have 40 px (1x) padding; the script knows it
3. Components page: `get_screenshot` of the page at full size, save as `comp-1x.png`
4. `python3 scripts/design-export.py <temp folder> design` (needs Pillow). It crops every frame
   named `N.M · Title`, reads the `Label N.M` notes, and rewrites READMEs and `manifest.json`.
   Sections without the approved marker are skipped and keep their last synced entry; the marker
   is not part of folder names or titles
5. Look at two or three crops to check nothing is cut. Commit as `docs(design): sync figma <date>`
6. If a section or frame was renamed or added, update the feature table in `design/README.md`
7. Figma variables changed (colors, radius, effects, text styles)? Open a separate code PR that
   updates `packages/ui/src/tokens.ts` with the Figma names (code rules apply, not this docs PR)
