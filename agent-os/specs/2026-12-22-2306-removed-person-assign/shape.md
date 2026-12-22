# Shape: "Removed person" in the calendar's Assign drawer (B466)

The web calendar and Today share one Assign (and Move) drawer. The API answers `""` as the name
of an erased tech (`jobs.free_techs`), so the drawer shows an empty row, "Assign to " and
" is busy then". Sources: product-spec F2, v0-acceptance F2 and F11, B283 ("Removed person"),
B443 (the same fix on the Jobs page, `../2026-12-22-2302-web-assign-follow-ups/`). No new route,
contract, table, permission or text.

## How

Names are set once with `personName`, in `readFreeTechs` of `features/calendar/api.ts`. The rows,
the main button, the note, the preview block and the Tech busy check all read that answer. Today
opens the same drawer (`AssignJob`), so it needs no code of its own.

## Decisions (autopilot, small and reversible)

- An erased tech stays pickable as before: the API decides who can take a job
- The one line is the same as in `features/jobs/api.ts`: each feature keeps its own API calls

## Look

No change: same rows, block and dialog, only the missing name is filled in.
