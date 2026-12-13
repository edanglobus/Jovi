# Design (from Figma)

The picture of every screen, exported from the Figma file
(https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk) on 2026-12-12. **Look here first** when a
task touches a screen; read the Figma node for exact values. Summary of the direction, tokens and
IA: `agent-os/product/reference/design.md`.

```
design/
  manifest.json          every group and screen: id, title, notes, Figma node, image, spec features
  app/<NN-feature>/      iPhone screens (2x PNG) + README with what each screen shows
  web/<wN-area>/         owner web screens (2x PNG) + README
  components/            design system overview per section (1x PNG) + README with component names
```

| App (iPhone)                  | Spec             | Web (owner)               | Spec     |
| ----------------------------- | ---------------- | ------------------------- | -------- |
| `00-login` (mockup, no Figma) | F18              |                           |          |
| `01-create-a-job`             | F1               | `w1-dashboard`            | F7, F9   |
| `02-job-offer-and-dispatch`   | F2, F3, F17      | `w2-calendar`             | F11      |
| `03-close-the-job`            | F4, F6           | `w3-jobs`                 | F1, F10  |
| `04-owner-today-and-dispatch` | F7, F2           | `w4-money`                | F5       |
| `05-money-and-balances`       | F5               | `w5-insights-and-history` | F9, F12  |
| `06-calendar`                 | F11              | `w6-customers`            | F8       |
| `07-monthly-insights`         | F9 (Ask Jovi V1) | `w7-team-and-settings`    | F18, 8.6 |
| `08-search-and-filters`       | F10              | `w8-import-from-excel`    | F12 (V1) |
| `09-guidance-and-states`      | F15, F17, F18    | `w9-ipad`                 | later    |
| `10-history-and-export`       | F12              | `w10-inventory`           | F14 (V1) |
| `11-inventory`                | F14 (V1)         |                           |          |
| `12-trade-packs`              | F18, 8.5         |                           |          |

App icon and wordmark: `brand/`. `app/00-login` and `brand/` are mockups, not Figma exports, so
they are not in `manifest.json` until a Figma frame exists. Search their READMEs instead.

## How agents use it

1. Find the screens for your feature here (or search `manifest.json` by spec id)
2. Open the PNGs to see the layout, then read the node with the Figma MCP
   (`get_design_context`, node id in the README) for spacing, tokens and text
3. Build from `@jovi/ui` components with the same names as `components/README.md`
4. Compare your screen to the PNG (Playwright screenshot of the web build, `new-screen` skill)

Sample data is the Locksmith pack; the product is trade-neutral.

## Keeping it fresh

Figma first, then the repo (product owner rule, 2026-12-13):

1. Every new or changed screen is designed in Figma first. No HTML mockups as the source
2. The product owner approves it. Approval is shown in Figma by adding
   `· approved YYYY-MM-DD` to the end of the section name (e.g. `0 · Log in · approved 2026-12-01`).
   Whoever edits an approved section removes the marker first; the owner adds a new date to
   approve the change
3. Only then run the `design-sync` skill: it exports each changed section from Figma and rebuilds
   this folder with `scripts/design-export.py`. Changed Figma variables go to
   `packages/ui/src/tokens.ts` in a separate code PR (normal code rules)
4. Keep it updated: every later approved Figma change gets a new sync. Never edit the PNGs by hand

The sync trusts the marker: if someone edits an approved section and forgets to remove it, a fresh
export ships the edit under the old date. Removing the marker before editing is the editor's job.

Sections synced before this rule have no marker yet. Until the product owner re-approves them, a
sync skips them and keeps their last entry (no `Approved:` date). Legacy groups (no `Approved:`
date, not stale) may be built from; stale groups may not. The gate covers app and web screens. The
Components page (design system) is exported on every sync, since components are reviewed through
the screens that use them.

Approved Figma sections win over anything in this folder. On purpose, this folder holds the last
approved version: Figma edits that are not approved yet are not here, and agents build from here.
A manifest group with `stale: true` was approved, then lost its marker in Figma and is being
changed (the sync prints `STALE` for it). Do not build from it until it is approved and synced again.
