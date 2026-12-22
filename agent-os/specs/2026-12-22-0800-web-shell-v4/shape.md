# Shape: web shell v4 (B344)

Backlog row B344: "Web shell v4: sidebar with business switcher and Nav items, page header; every
route renders in it". Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved, ADR
0022). Builds on B342 primitives and B343 composites (`@jovi/ui/web`). Replaces the look of the
B99 shell (`agent-os/specs/2026-12-14-2230-web-layout`); its routes, permissions and behaviour stay.

Designs: `design/v4/screens-ledger.png` (Figma 303:1707; web Jobs 303:1709 and web Today 303:1937
both show the sidebar and page header), `design/v4/components.png` (287:36, Nav item: 36 high,
icon 20 + label, selected on `bg/selected`).

## What we build

New pieces in `packages/ui/src/web/` (text props only, exported from the door, one story each).
The app can't style with classes (the door's `styles.css` scans only `packages/ui/src/web`), so
the shell's layout lives in these pieces, not in app inline styles.

| Name          | Props                                                                                       | Look (Ledger v4.4)                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NavItem`     | `label`, `icon`, `href`, `active?`, `collapsed?`, `render?` (the app's router link element) | 36 high, radius 8, icon 20 + 14/500 label; active `bg/selected`, `text/primary`, `aria-current="page"`; hover `bg/hover`; collapsed: icon only, named by `label` |
| `Sidebar`     | `label` (names the `<nav>`), `collapsed?`, `top`, `children` (items), `bottom`              | Full height, sticky, white, 1 px end line (about 264 wide, 72 collapsed); top (logo, card), items, bottom pinned (Settings, user)                                |
| `SidebarCard` | `name`, `detail?`, `trailing?`, `collapsed?`, `bordered?`                                   | Avatar sm (initials, tint from `name`), name 13/600, detail 12 `text/secondary`; bordered card radius 12 for the business, plain for the user footer             |
| `Logo`        | `label` ("jovi")                                                                            | Brand square with the first letter, word 18/600 ink (brand blue only here, as the umbrella spec says)                                                            |
| `PageHeader`  | `title`, `subtitle?`, `actions?`                                                            | `<h1>` 30/38 600 -2%, subtitle 14 `text/secondary`, actions in a row at the end, top aligned                                                                     |

In `apps/web/src/features/shell/`:

- `nav.ts` keeps one line per section with the same paths and actions. Order and words follow
  the design: Today (`/`, was "Dashboard"), Calendar, Jobs, Money, Insights, Customers, Team in
  the list; Settings at the bottom (`place: "bottom"` replaces `group`). No group lines
- `AppShell` uses `Sidebar`: `Logo`, the business card, the items, then Settings and the user
  footer at the bottom; the collapse button stays (icon only, by the logo). Content on `bg/page`
  with the toolbar at the top end: New job (Primary sm, `plus`, when a business gives
  `job.create`; moved from the sidebar, B345/B346 may move it into their page header) and the
  notifications bell (unchanged)
- Business card: the business the pages show (`viewAllBusiness`), its name from
  `listMyBusinesses` and "Owner" when `owner` is true. Loading or a failed read: no name, the
  page still renders (display only)
- User footer: avatar, username (else the email) and the email from `getMyLogin`; a 404
  `login_not_found` or a failed read hides the footer
- `features/ui` `PageHeader` keeps its props and renders the door's `PageHeader`, so every page
  gets the v4 header now; page bodies move in B345-B348
- Reads: `["shell", "businesses"]`, `["shell", "login"]` (TanStack Query, `staleTime` 5 min). No
  new route, no contract change, no table

Every route under the `shell` layout renders in it: `/`, `/calendar`, `/jobs`, `/customers`,
`/money`, `/insights`, `/insights/compare`, `/insights/history`, `/team`, `/settings`,
`/setup/job-types` and not found. `/log-in`, `/create-account`, `/setup/invite` stay bare.

The B99 nav test that pins "Dashboard" and three groups changes with this spec.

## Questions for Edan (`needs-edan`, out of scope here)

- Switching business on web: picking another business in the card would have to change the
  business every page shows (today each page takes the first business with its action). Should
  it, and should the choice be kept? Until then the card shows the business with no menu
- The design's footer shows the person's name; no API gives the caller's own name (only
  username and email). Add one, or keep username and email?

## Out of scope

Switching business and the caller's own name (above), page bodies (B345-B348), a narrow web
layout, a saved collapsed choice, log out in the shell, dark mode.
