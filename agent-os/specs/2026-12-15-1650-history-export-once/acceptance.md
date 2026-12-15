# Acceptance: History export runs one at a time (B213)

Each line becomes one test with the same words. Tests are written before code.
Sources: B211 spec (`2026-12-15-1700-archive-export`), B106 spec (`2026-12-15-0555-web-insights`),
product spec F12 ("download on web"), `standards/global/errors.md`. DOM tests in
`pages/archive-page.dom.test.tsx` and `pages/insights-page.dom.test.tsx`.

## History: a chip press while exporting

- [ ] Given an export of 2026 is running, when the owner presses the 2025 chip, then the year in view is 2025 and the button still reads "Exporting…" and is off
- [ ] Given an export of 2026 is running and the owner pressed the 2025 chip, when they press Export to Excel, then nothing more is asked (`exportJobs` called once)
- [ ] Given an export of 2026 is running and the owner pressed the 2025 chip, when the answer comes, then the 2026 file downloads once and no banner shows over 2025
- [ ] Given an export of 2026 is running and the owner pressed the 2025 chip, when the export fails, then no "Export failed" banner or Try again shows over 2025
- [ ] Given the 2026 run has ended after the 2025 chip press, when the button shows, then it reads "Export to Excel" and is on, and a press asks 2025's bounds
- [ ] Given no export is running and a banner shows after exporting 2026, when the owner presses another chip, then the banner goes (B211, unchanged)

## This month: a month pick while exporting (shared hook)

- [ ] Given an export of the month in view is running, when the owner picks another month, then the button still reads "Exporting…" and is off, and a press asks nothing more

## Permissions

- [ ] Given an export for business A is running and the owner pressed another chip, when the answer comes, then the banner and Try again never use another business's id (B211 lines stay green)

## Out of scope

- A business change while an export runs, cancelling a run, a progress bar. See `shape.md`
