# Acceptance: Export keeps running on a business change (B217)

Each line becomes one test with the same words. Tests are written before code.
Sources: B213 spec (`2026-12-15-1650-history-export-once`), B211 spec
(`2026-12-15-1700-archive-export`), B106 spec (`2026-12-15-0555-web-insights`), product spec F12
("download on web"), and the decision recorded in `shape.md`. DOM tests in
`pages/archive-page.dom.test.tsx` and `pages/insights-page.dom.test.tsx`.

## History: business A -> B while A's export runs

- [ ] Given an export for business A is running, when the business in view changes to B, then B's button reads "Export to Excel" and is on
- [ ] Given an export for business A is running and the business changed to B, when A's answer comes, then A's file downloads once and no banner shows on B
- [ ] Given an export for business A is running and the business changed to B, when A's export fails, then no "Export failed" banner or Try again shows on B
- [ ] Given an export for business A is running and the business changed to B, when the owner presses Export to Excel, then `exportJobs` is asked with B's id and B's year bounds
- [ ] Given exports for A and then B are running, when B's button shows, then it reads "Exporting…" and is off, and a press asks nothing more
- [ ] Given an export for business A is running and the business changed to B, when the business changes back to A before A's answer, then the button reads "Exporting…" and is off, and a press asks nothing more
- [ ] Given an export for business A is running and the owner went to B and back to A, when A's answer comes, then A's file downloads once and A's banner shows
- [ ] Given an export for business A ended while B was in view, when the business changes back to A, then no banner from that run shows and the button reads "Export to Excel" and is on
- [ ] Given an export for business A ended while A was in view, when the business changes to B and back to A, then no banner from that run shows and the button reads "Export to Excel" and is on
- [ ] Given an export for A is running, when the business in view changes to B on the same mount, then the very first render on B has no "Exporting…", no banner, and Export on
- [ ] Given A's export failed while A was in view, when the business in view changes to B on the same mount, then the very first render on B has no banner and Export on

## This month: business A -> B while A's export runs (shared hook)

- [ ] Given an export of A's month in view is running, when the business in view changes to B, then B's button is on and a press asks B's month with B's id
- [ ] Given an export for A is running and the business changed to B and back to A, when the button shows, then it reads "Exporting…" and is off, and a press asks nothing more

## Permissions

- [ ] Given an export for business A is running and the business changed to B, when any banner or Try again shows on B, then it never uses A's id (Try again asks B's own last ask only)

## Out of scope

- Cancelling a run, a progress bar, a late banner for a run that ended away from view. See `shape.md`
