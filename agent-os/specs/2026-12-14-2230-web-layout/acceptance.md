# Acceptance: Owner web layout (B99)

Source: backlog row B99 (approved by Edan with ADR 0016), ADR 0016 (sidebar, wide tables,
drawers; owners only), product-spec 8.6 (actions, not roles; the app hides as convenience only),
approved designs `design/components/15-web.png` (WebSidebar, PageHeader, table rows, Drawer),
`design/components/14-messages-and-overlays.png` (EmptyState, banners),
`design/web/01-dashboard-owner-and-dispatcher/` (collapsed, loading, error, offline frames),
`design/web/new-communication-and-system-web/system-not-found-404.png`, and the autopilot rule
"UI built for change".

## Shell and sidebar

- [ ] Given a signed-in owner, when any section page opens, then it shows the sidebar and the page in the content area
- [ ] Given the log in page, when it shows, then there is no sidebar
- [ ] Given the sidebar, when it shows, then it lists Dashboard, Calendar, Jobs, Customers, Money, Insights, Team and Settings in that order, in three groups
- [ ] Given the person is on `/jobs`, when the sidebar shows, then only Jobs is marked active (`aria-current="page"`)
- [ ] Given the person is on `/`, when the sidebar shows, then Dashboard is active and no other item is
- [ ] Given the open sidebar, when the toggle is pressed, then it collapses to icons only, the toggle says expand and `aria-expanded` is false
- [ ] Given the collapsed sidebar, when it shows, then every item still has its name for screen readers and as a tooltip
- [ ] Given the collapsed sidebar, when the toggle is pressed again, then the labels show again
- [ ] Given a section with no page built yet, when its item is opened, then it shows a page header with the section name and a "Coming soon" empty state
- [ ] Given a URL that matches no page, when a signed-in owner opens it, then the 404 page shows inside the shell with "We can't find that page" and "Go to Dashboard"

## Components

- [ ] Given a `PageHeader` with title, subtitle and an action, when it renders, then the title is the page's heading and the action sits at the inline end
- [ ] Given a `Table` with columns and rows, when it renders, then it shows a header row and one row per item
- [ ] Given a table row, when it is clicked or Enter is pressed on it, then `onSelect` gets that row's id
- [ ] Given a selected row id, when the table renders, then that row is tinted and `aria-selected` is true, the others false
- [ ] Given an open `Drawer`, when it renders, then it is a dialog named by its title, at the inline end, with a close button and a footer slot
- [ ] Given an open drawer, when Escape is pressed or the close button is clicked, then `onClose` runs
- [ ] Given an open drawer, when Tab is pressed on its last control or Shift+Tab on its first, then focus wraps inside the drawer
- [ ] Given `EmptyState` with an action, when it renders, then it shows icon, title, body and the action button
- [ ] Given `LoadingState`, when it renders, then a status region says "Loading…" and skeleton blocks show
- [ ] Given `ErrorState`, when "Try again" is pressed, then `onRetry` runs
- [ ] Given each `Banner` type (info, warning, error, success, offline), when it renders, then it shows its icon, title, body and action with that type's colors
- [ ] Given `OfflineBanner`, when "Retry connection" is pressed, then `onRetry` runs

## Page states

- [ ] Given a query still loading with no data, when `pageState` runs, then it is `loading`
- [ ] Given a loaded query with no items, when `pageState` runs, then it is `empty`
- [ ] Given a failed query whose error is not `service_unavailable`, when `pageState` runs, then it is `error`
- [ ] Given `service_unavailable` or the browser offline, when `pageState` runs, then it is `offline`
- [ ] Given data already loaded and the browser goes offline, when `pageState` runs, then it is `offline` and the data is still shown under the offline banner
- [ ] Given the browser fires `offline` then `online`, when `useOnline` listens, then it reports false then true

## Built for change

- [ ] Given the shell, components and pages of this slice, then every word comes from `t()` and every color from a `tokens.css` variable (no raw hex)
- [ ] Given the styles of this slice, then they use start/end, never left/right (RTL lint)
- [ ] Given `NAV_SECTIONS`, when a section is added to the list, then it shows in the sidebar with no other change

## Permissions

- [ ] Given an owner whose businesses give every section's action, when the sidebar shows, then all eight sections show
- [ ] Given a person without `team.manage` and `business.manage` in any business, when the sidebar shows, then Team and Settings are hidden
- Hiding is a convenience only (product-spec 8.6, layer 1): the API checks every action per
  business. Techs never reach the shell (`AuthGate`, B97). Business A vs B: no data is read here

## Out of scope

- Sidebar business header and person footer, counts, "New job", "Help & shortcuts", top bar
  with breadcrumb and search, command palette, notifications panel
- "Log out" of this browser (no design; needs Edan), session expired modal, business picker
- Inventory (F14, V1), page content of each section (B100 to B106)
