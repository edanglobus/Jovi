# Shape: Owner web layout (B99)

## Scope

The frame every owner web page hangs on (ADR 0016), plus the small reusable web components the
next web items (B100 to B106) need. No API, contract or DB change.

1. **App shell** `apps/web/src/features/shell/`: `AppShell` = `WebSidebar` + content area
   (max 1200 wide, 24 px gutters, sidebar 248 wide; `design/components/15-web.png` note).
   Wired in the router as a pathless layout route under the root `AuthGate`; `/log-in` stays
   a bare page outside it
2. **WebSidebar** (Figma `WebSidebar`, `Active=<section>`): one item per section, icon + label,
   active item tinted (`aria-current="page"`), groups split by a line like the design:
   Dashboard, Calendar, Jobs, Customers | Money, Insights | Team, Settings.
   **Collapsed** (`dashboard-dashboard-sidebar-collapsed.png`): icons only, a toggle chevron
   (`aria-expanded`, label through `t()`), each item keeps its name (`aria-label`, `title`).
   The sections live in one list, `nav.ts` (`NAV_SECTIONS`: key, path, icon, label key, group,
   action), so adding or moving a section is one line. Plain `.ts` helpers:
   `activeSection(pathname)`, `visibleSections(businesses)` (a section shows when any business
   gives its action, display only), `toggleCollapsed`
3. **Section routes** `src/routes/`: `/` Dashboard, `/calendar`, `/jobs`, `/customers`, `/money`,
   `/insights`, `/team`, `/settings`. Until its item lands each renders `ComingSoonPage`:
   `PageHeader` with the section name + `EmptyState`. Each later item swaps one route's page
4. **Not found**: an unknown URL inside the shell shows `NotFoundPage`
   (`design/web/new-communication-and-system-web/system-not-found-404.png`): sidebar kept,
   "404", "We can't find that page", a short body and "Go to Dashboard"
5. **Reusable web components** `apps/web/src/features/ui/` (the web's counterpart of
   `@jovi/ui`, named like the Figma library; `index.ts` door):
   - `PageHeader`: title, optional subtitle, actions slot (Figma `PageHeader`)
   - `Table` + `TableRow` (`State=Header | Default | Selected`): columns, rows, a row click or
     Enter selects it, the selected row is tinted and `aria-selected`
   - `Drawer` (Figma `Drawer`): side panel at the inline end, title, close button, body,
     footer actions slot; `role="dialog"` named by its title; Escape and the close button close
     it; focus goes into it on open and back on close; Tab and Shift+Tab wrap inside it
     (`aria-modal`), plain `tabTarget` in `drawer.ts`
   - `EmptyState` (section 14): round icon, title, body, optional action button
   - `LoadingState`: "Loading…" text (`role="status"`) + skeleton blocks (01 Loading frame)
   - `ErrorState`: icon tile, title, body, "Try again" (01 Error frame)
   - `Banner` (`Type=Info | Warning | Error | Success | Offline`, section 14) and
     `OfflineBanner`: offline icon, title, body, "Retry connection" (01 Offline frame)
   - `Button` (section 07, `Variant=Accent | Ghost`) and `Icon` (section 06 names, inline SVG)
   - `pageState({ isPending, hasData, isEmpty, errorCode, online })` in plain `.ts`:
     `loading | empty | error | offline | ready`; `service_unavailable` or `online: false`
     means offline, and data already loaded keeps showing under the offline banner.
     `useOnline()` reads `navigator.onLine` and the `online`/`offline` events

## Decisions (small, reversible, autopilot)

- **Nav sections from `design/components/15-web.png`**, which matches the approved
  `design/web/dashboard` frame and backlog rows W1 to W7 (B100 to B106). The older
  `design/web/01..08-*` exports draw another list (Dispatch, Calls, Technicians,
  Reports & Payroll): those frames are used only for the page frame and the state layouts.
  Question to Edan (needs-edan)
- **Inventory** is in the component but is F14, V1 (roadmap): not shown. One line in `nav.ts`
- **Not built sections** go to a placeholder (`ComingSoonPage`) made only of approved parts
  (PageHeader + EmptyState), not to the 404: a nav item that says "not found" reads as a bug.
  Text: "Coming soon" / "This page is on its way."
- **Shown by action, not role** (`security/permissions.md`): Dashboard, Calendar, Jobs
  `job.view_all`; Customers `customer.view`; Money `balance.view_all`; Insights
  `analytics.view_all`; Team `team.manage`; Settings `business.manage`. Display only; the
  API checks every call
- **Collapsed state** in memory, open on load; not saved (no design for it; cheap to add later)
- **Icons**: inline SVG in `features/ui/Icon.tsx`, names from section 06 (`home`, `calendar`,
  `list`, `users`, `wallet`, `chart`, `user`, `settings`, `chevron-left`, `chevron-right`,
  `info`, `alert`, `check`, `wifi-off`, `x`). No icon package (web may not import `@jovi/ui`)
- **Styles**: inline style objects from `tokens.css` variables (as `features/auth`), logical
  start/end only; the collapse chevron flips in RTL (`:dir(rtl)` via a `data-flip` style)
- **Sizes** not in the tokens (sidebar 248 and collapsed 72, content 1200) are named constants
  in `features/ui/layout.ts`, one place to change
- `features/start` keeps only `StartErrorPage`; its placeholder `HomePage` goes (Dashboard
  placeholder replaces it)

## Routes

None. No API route, contract or migration.

## Out of scope

- Sidebar business header (avatar, business name, "Avi · Owner") and the person footer: no API
  answers the business or person name yet; comes with Team and settings (B103)
- Sidebar counts (Dashboard 2, Jobs 23): data from B100, B101
- "New job" in the sidebar and headers: the New job drawer is B101
- "Help & shortcuts", the top bar with breadcrumb and "Search anything / Ctrl K", the command
  palette, the notifications panel: no item yet
- "Log out" of this browser: no design shows it (Login & security logs out other devices only);
  closing the tab signs out (B97). Question to Edan (needs-edan)
- Session expired modal (`system-session-expired-modal.png`): later item
- Business picker for people in several businesses
- Page content of every section (B100 to B106)
