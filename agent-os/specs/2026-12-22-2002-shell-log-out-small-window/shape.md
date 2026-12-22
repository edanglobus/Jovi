# Shape: Log out and small windows in the shell (B393, B402)

One PR, both change `apps/web/src/features/shell`. No route, table, permission or auth logic change.

Sources, named on each acceptance line:

- **B393**: backlog row, "signed-in owners get a Log out button in the shell"
- **B402**: backlog row, "close the menu by default there and keep New job reachable"
- **B344**: `../2026-12-22-0800-web-shell-v4` (the shell; it left both items out of scope)
- **B390**: `../2026-12-22-1100-clear-reads-on-sign-out` (what ends with the session)
- **v4**: `design/v4/screens-ledger.png` and `v0-release/web-*.png` (the footer: avatar, name, email)

**No picture draws the Log out button or a narrow shell.** Both use existing v4 components only.

## Log out (B393)

- `WebSidebar`'s bottom part gets one `Menu` from `@jovi/ui/web`: the three dots icon button, named
  "Account menu", with one item, "Log out". No confirm, not red
- Where it sits: open, at the end of the user footer's row; collapsed, under the avatar; no login
  (loading, 404 or a failed read), alone at the end of the row. It is always the same element, so a
  login that lands late never closes an open menu
- `SidebarCard`'s `trailing` hides when collapsed, so the `Menu` goes beside the card in a small box
  in `WebSidebar`. `packages/ui` does not change
- Log out is `useLogOut` from `features/auth`, the hook behind the "use the phone app" page. The only
  change there is its export from the door
- `ShellLayout` calls the hook and passes `account?: { logOut, failed }` to `AppShell`, which passes
  `logOut` on. Optional, since other features' tests mount `AppShell` with a faked auth door; a
  `ShellLayout` test pins the wiring. Without `account` no menu shows
- It worked: the session run ends, so `AuthGate` opens `/log-in` and B390 clears reads and drafts
- It failed (only a remembered session, it stays): a `Banner` `type="error"` above the toolbar,
  sticky at the top so it shows on a scrolled page. In the content, since 72 px is too thin for it.
  The next try hides it

| Key                  | Words                                          |
| -------------------- | ---------------------------------------------- |
| `nav.account`        | Account menu (new)                             |
| `usePhoneApp.logOut` | Log out (exists)                               |
| `logOut.failed`      | We couldn't log you out. Try again. (exists)   |
| `logOut.failedBody`  | You are still logged in on this browser. (new) |

## Small windows (B402)

- Narrow is a window under 900 px, where the v4 jobs table changes too. One constant and one hook,
  `hooks/use-narrow-window.ts` (`matchMedia("(min-width: 900px)")`, turned around)
- The menu's state is worked out, not copied in an effect: with no press it is closed when narrow and
  open when wide (`hooks/use-sidebar-collapsed.ts`). A press counts for the side of 900 px it was made on, and each side remembers its
  own last press: one made while narrow never erases an earlier wide one. Still in memory only
- Closed is today's collapsed sidebar (72 px, icons, "Expand sidebar"). At 390 px that leaves 278 px
  for New job and the bell, at 320 px 208 px
- Opened on a narrow window it takes 264 px as today and can cover New job, so picking an item closes
  it, and so does the collapse button. From 900 px up picking an item changes nothing

## Small choices made here (reversible, no person asked)

1. A three dots menu, not the whole footer as a button: `Menu` gives it as is, and it also works with
   no name
2. 900 px, not a phone width: v4's one small screen number. A half screen window or a tablet starts
   closed too, one press opens it
3. No scrim or floating menu on narrow windows: closed by default and closing on a pick is enough
4. Each side of 900 px keeps its own last press, not one shared choice: opening the menu for a moment
   on a small window should not change the big one
5. Log out asks nothing, as on the phone app page. An unsent New job draft goes with it (B390)

## Out of scope

- Which cookie a late answer changes (B396), tabs that share a browser (B394)
- **A late log out answer ends the next person's session** (security review of PR 682, older than this
  button): A presses Log out, B logs in on the same tab before A's answer lands, and B is logged out
  too. It also happens after two presses or a 401 meanwhile. No data of A reaches B. It belongs to the same
  order of answers as B396, which is built next and now names the page and tab session too, because
  patching this race piece by piece brought new faults before (B390)
- The "could not log out" alert stays until the next try or log out
- A saved menu choice, a phone layout of the pages, switching business, the person's own name
