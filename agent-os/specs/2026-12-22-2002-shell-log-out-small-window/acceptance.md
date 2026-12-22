# Acceptance: Log out and small windows in the shell (B393, B402)

Each line becomes one test with the same words. Tests: `apps/web/src/features/shell/*.dom.test.tsx`
(happy-dom, a faked `matchMedia`). Sources are explained in `shape.md`.

## Log out (B393)

- [ ] Given a signed-in owner with the sidebar open, when they press "Account menu" in the user
      footer, then a menu opens with one item, "Log out" (B393, v4)
- [ ] Given the collapsed sidebar, then "Account menu" still shows under the avatar and opens the same
      menu (B393)
- [ ] Given `getMyLogin` is loading, answers 404 or fails, then no name or avatar shows in the footer
      and "Account menu" still opens "Log out", open and collapsed (B393, B344)
- [ ] Given the menu is open while `getMyLogin` loads, when the login arrives, then the menu stays
      open (B393)
- [ ] Given `ShellLayout`, when "Log out" is picked, then the auth door's `useLogOut` log out runs
      once (B393)
- [ ] Given a signed-in owner in the real app, when "Log out" is picked, then the log in page shows
      and the shell is gone (B393, B390)
- [ ] Given a log out that fails, then the page stays and an alert says "We couldn't log you out. Try
      again." with the sidebar open or collapsed (B393)
- [ ] Given that alert, when "Log out" is picked again, then the alert goes away while it tries (B393)

## Small windows (B402)

- [ ] Given a window under 900 px, when the shell opens, then the menu is closed: icons only, the
      button says "Expand sidebar", and New job and the bell show in the toolbar (B402)
- [ ] Given a window of 900 px or more, when the shell opens, then the menu is open, as before
      (B402, B344)
- [ ] Given a window under 900 px, when "Expand sidebar" is pressed, then the labels show; "Collapse
      sidebar" closes it again (B402)
- [ ] Given the menu opened on a window under 900 px, when an item is picked, then the menu closes
      (B402)
- [ ] Given a window of 900 px or more, when an item is picked, then the menu stays as it was (B402)
- [ ] Given an untouched menu, when the window crosses 900 px, then the menu closes going under and
      opens going over (B402)
- [ ] Given the menu collapsed by a press at 900 px or more, when the window goes under 900 px and
      back, then it is still collapsed (B402)
- [ ] Given a window under 900 px, when New job is pressed, then the New job drawer opens (B402)

## Permissions

- [ ] Given a person whose business gives only `job.view_all`, then "Account menu" and "Log out" show
      too: log out needs no action (B393)
- [ ] Given person A logs out from the shell and person B logs in on the tab, then the footer never
      shows A's name or email (B390)

## Review check (not a unit test)

- Real browser (Vite and Playwright routes, learning #671) at 390, 899, 900 and 1280 px: New job is
  not covered on load and a click opens the drawer; the account menu is fully on screen, open and
  collapsed

## Out of scope

- The cookie order in one tab (B396) and tabs that share a browser (B394)
- A floating menu with a scrim, a saved menu choice, a phone layout of the pages
