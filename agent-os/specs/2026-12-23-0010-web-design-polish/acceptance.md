# Acceptance: web design polish

- [x] Given a wide window, when a page shows, then New job and the bell are in the page's header, once
- [x] Given a page without a header, then the shell still shows New job and the bell
- [x] Given a phone's window, then New job and the bell stay on the menu's line
- [x] Given a section or a page under it, then the browser tab says the section and the app; elsewhere the app alone
- [x] Given the sidebar, then its logo is the app icon's picture, and Jobs has the briefcase
- [x] Given no filter (every job matches), then the jobs page has no "Showing N of N jobs" line; with fewer it reads "Showing 8 of 128 jobs"
- [x] Given a list too narrow for its views, then they stay on one line and scroll sideways (picture `web-segmented--scrolls`)
- [x] Given the shared `Input` as a search box (Jobs), then it is a pill; other fields keep radius 8 (picture). Customers keeps its old box until B348
- [x] Given a phone's window, then a done Get started step is one line: check, title, Done (picture `web-steptile--small-screen`)

## Permissions

No change: New job still shows only with `job.create`, and the API decides.

## Out of scope

Everything in "Not here" in `shape.md`.
