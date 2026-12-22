# Acceptance: web shell v4 (B344)

Each line becomes one test with the same words. Tests: `packages/ui/src/web/<Name>.test.tsx`
(server markup, happy-dom for clicks), `packages/ui/src/web/door.test.ts`,
`apps/web/src/features/shell/*.test.ts(x)`, `apps/web/src/router.test.ts`.

## Door (`@jovi/ui/web`)

- [x] Given `@jovi/ui/web`, then it exports `NavItem`, `Sidebar`, `SidebarCard`, `Logo` and
      `PageHeader`, and each has a `Web/<Name>` story file next to it

## NavItem

- [x] Given `label`, `icon` and `href`, then a link to `href` shows the icon (hidden from screen
      readers) and the label, 36 px high
- [x] Given `active`, then the link has `aria-current="page"` and `bg-bg-selected`; not active,
      then no `aria-current` and hover `bg-bg-hover`
- [x] Given `collapsed`, then only the icon shows and the link is named by `label`
- [x] Given `render` (a router link element), then the item renders through it with the same
      `href`, classes and `aria-current`

## Sidebar, SidebarCard, Logo

- [x] Given `label`, `top`, items and `bottom`, then a `<nav>` named by `label` shows `top`, the
      items, and `bottom` pinned to the bottom, full height, white with a 1 px end line
- [x] Given `SidebarCard` with `name` and `detail`, then an avatar with the name's initials, the
      name and the detail show; `bordered` draws the 1 px card, radius 12
- [x] Given `Logo label="jovi"`, then the brand square and the word "jovi" show, named once for
      screen readers

## PageHeader

- [x] Given `title`, `subtitle` and `actions`, then one `<h1>` with the title (30/38, 600), the
      subtitle under it in `text-text-secondary`, and the actions at the end of the same row
- [x] Given only `title`, then no subtitle and no actions box show
- [x] Given the web's `PageHeader` from `features/ui`, then it renders `@jovi/ui/web`'s
      `PageHeader` with the same props

## Shell sections

- [x] Given the sidebar, when it shows, then it lists Today, Calendar, Jobs, Money, Insights,
      Customers and Team in that order, and Settings at the bottom
- [x] Given each section, then it keeps its path and action: Today `/` and Calendar and Jobs
      `job.view_all`, Money `balance.view_all`, Insights `analytics.view_all`, Customers
      `customer.view`, Team `team.manage`, Settings `business.manage`
- [x] Given the path `/insights/compare`, when the sidebar shows, then Insights is the active item
      (`aria-current="page"`); `/` makes only Today active
- [x] Given the sidebar open, when the collapse button is pressed, then items show icons only and
      the button says "Expand sidebar"; pressed again, labels come back

## Business card and user footer

- [x] Given `listMyBusinesses` answers the shown business (first with `job.view_all`) with
      `owner: true`, then the card shows its name and "Owner"
- [x] Given `listMyBusinesses` still loading or failed, then the card shows no name and the page
      still renders
- [x] Given `getMyLogin` answers an email and a username, then the footer shows an avatar, the
      username and the email; with no username, the email shows on one line only
- [x] Given `getMyLogin` answers 404 `login_not_found` or fails, then no footer shows

## Toolbar

- [x] Given a business gives `job.create`, then the toolbar shows a Primary "New job" button that
      opens the New job drawer; none gives it, then no button
- [x] Given the shell, then the notifications bell still shows in the toolbar

## Every route in the shell

- [x] Given each route under the shell (`/`, `/calendar`, `/jobs`, `/customers`, `/money`,
      `/insights`, `/insights/compare`, `/insights/history`, `/team`, `/settings`,
      `/setup/job-types`, an unknown path), when it renders, then it is inside the sidebar shell;
      `/log-in`, `/create-account` and `/setup/invite` are not

## Stories and screenshots

- Review check (not a unit test): new `web-*` story screenshots (NavItem, Sidebar, PageHeader)
  looked at by eye next to `design/v4/screens-ledger.png`; a before and after of `/jobs` next to
  frame 303:1709 in the PR; other baselines do not change

## Permissions

- [x] Given a person whose business gives only `job.view_all`, then Money, Insights, Customers,
      Team and Settings do not show (display only; the API checks every call)
- [x] Given a person in business A and B, then the card names only the shown business, never
      another business's data

## Out of scope

- Switching business, the caller's own name (questions for Edan in `shape.md`)
- Page bodies (B345-B348), narrow web layout, saved collapsed choice, log out in the shell
