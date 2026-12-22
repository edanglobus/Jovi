# Acceptance: The owner web on a phone (B415, B416)

Each line becomes one test with the same words, but the "Real browser" lines, checked by hand at
390 px. Phone = a window under 600 px.

## Menu (B415)

- [x] Given a phone, when the shell opens, then no sidebar shows and the toolbar has "Open menu", New job and the bell
- [x] Given a phone, when "Open menu" is pressed, then the whole menu with labels shows in a dialog over the page
- [x] Given the open menu on a phone, when "Close menu" is pressed, then it closes
- [x] Given the open menu on a phone, when Escape is pressed, then it closes
- [x] Given the open menu on a phone, when an item is picked, then the page changes and the menu closes
- [x] Given the open menu on a phone, when "Log out" is picked in the account menu, then the log out runs once
- [x] Given the open menu on a phone, when the window grows to 600 px or more, then the dialog is gone and the icon strip shows
- [x] Given a window of 600 to 899 px, then the icon strip shows and there is no "Open menu"
- [x] Given a phone, when New job is pressed, then the New job drawer opens
- [x] Given `NavSheet` open, then a modal dialog named by its label sits at the inline start

## Pages (B416)

- [x] Given a table, then each cell carries its column's header for the phone look
- [x] Given a drawer with a footer, then its buttons may wrap
- [x] Given a page header with actions, then under 600 px they go below the title

## Real browser, 390 px

- [x] No owner page scrolls sideways, with the menu closed or open
- [x] The notifications panel is never wider than the window
- [x] The job drawer's and New job drawer's buttons are all on the screen
- [x] A press on the dimmed page closes the menu
- [x] The Settle up menu opens on the screen
- [x] Every value of the Customers and Team tables can be read

## Permissions

- [x] Given a person whose business gives only `job.view_all`, when the menu opens on a phone, then Settings is not in it

## Out of scope

- See `shape.md`
