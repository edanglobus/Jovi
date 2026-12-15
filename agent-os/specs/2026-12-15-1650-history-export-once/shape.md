# Shape: History export runs one at a time (B213)

Fix from the #301 AI review (B211). On the web History page (`/insights/history`), pressing a
year chip calls `exporter.reset()`. TanStack's `reset()` also clears `isPending` while the
request still runs, so the button turns on again and a second export can start while the first
still downloads its file. This breaks the "one run at a time" rule of `useExport` and the B211
line "Given an export is running ... a second press asks nothing". This month's month menu
(B106, `use-insights.ts` `onPick`) calls the same `reset()` and has the same hole.

Sources: B211 spec (`2026-12-15-1700-archive-export`: one run at a time, banner goes on a chip
press, Try again asks the same year), B106 spec (`2026-12-15-0555-web-insights`: "Exporting…",
second press asks nothing), `standards/global/errors.md` (no surprising state). Product spec F12
"download on web": a file the owner asked for still downloads.

## Behavior

- A chip press (or This month's month pick) while an export runs still changes the year (or
  month) in view: chips are navigation and the year lives in the URL
- The running export is not dropped: the button stays "Exporting…" and off, a second press asks
  nothing, and the asked file downloads once when the answer comes
- Its banner (success, too large or failed) belongs to the year it asked for, so it never shows
  over another year, and Try again never asks the old year from the new one
- With no run going, a chip press clears the banner as in B211 (unchanged)

## Web (`apps/web/src/features/insights`), no API, contract, SQL or `openapi.yaml` change

`hooks/use-export.ts` (shared, so History and This month both get the fix):

1. `reset()` does nothing while a run is pending (`run.isPending`)
2. The last run counts only when its ask matches the ask in view (same business id and same
   `from`/`to`), not only the same business id as today. A run for another year or month is
   "none": no banner, no Try again. `exporting` and `canExport` still follow the run itself

`use-archive.ts` and `use-insights.ts` keep calling `reset()` on a chip press or month pick.

## Out of scope

- Changing the business while an export runs (the `businessId` effect in `useExport` also calls
  `reset()`). Whether A's file should still download after switching to B, and whether B may
  export at once, is a product call; candidate row "Web export: business change during a running
  export (from B213)"
- Cancelling a running export, a progress bar, background export to Storage
- The phone's export (its own screen)
