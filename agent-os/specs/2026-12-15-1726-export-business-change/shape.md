# Shape: Export keeps running on a business change (B217)

Row B217, from the B213 "Out of scope" (`2026-12-15-1650-history-export-once/shape.md`). Web
History (`/insights/history`, B211) and This month (`/insights`, B106) share `useExport`
(`apps/web/src/features/insights/hooks/use-export.ts`).

## What happens today (A -> B while A's export runs)

`useExport` has a `businessId` effect that calls TanStack's raw `reset()` (not the guarded one
from B213). `reset()` detaches the observer from A's mutation, but the mutation itself goes on:

- A's file still downloads once (`downloadFile` runs inside `mutationFn`). Good
- No banner or Try again from A shows on B (the observer no longer sees A's run). Good
- B's Export is on at once (`isPending` is false after the reset). Good
- Hole: "running" lives only in the observer. Going back to A (or a remount, which is what a
  business change does in the page tests) while A still runs shows Export on, and a press starts
  a second A run: two A files, which breaks "one run at a time" (B211, B213). Same for B: start
  B, switch to A (reset drops B's state), back to B while B runs, press again: a second B run

## Decision (autopilot default, reversible)

A business change while an export runs does not cancel it and does not block the new business.
Runs are counted **per business**: at most one run per business at a time, and a run of A never
shows on, blocks, or is retried from B. Why this default: F12 "download on web" (a file the owner
asked for still downloads, as in B213), B211/B213 "one run at a time" and "no banner over another
ask", and `standards/global/errors.md` (no surprising state). Reversible: one hook, no API,
data or contract change. The other options (cancel A's run, or keep B's Export off until A ends)
are a one-line change in the same hook if Edan prefers them.

## Behavior (History and This month, same hook)

- A -> B while A runs: A's file downloads once when its answer comes; no "Exporting…", banner
  (success, too large or failed) or Try again from A shows on B; B's Export is on at once
- B's own run counts on its own: while it runs, B's button reads "Exporting…" and is off and a
  second press asks nothing; its banner and Try again use B's ask only
- Back to A while A's run still goes: A's button reads "Exporting…" and is off, a press asks
  nothing (one run at a time per business). When A's answer comes while A and the same ask are
  in view, A's banner shows as today (B213: only for the ask in view)
- Back to A after A's run ended while on B: no banner from that run (it ended away from view,
  like a chip press in B211); Export is on
- Back to A after A's run ended while A was in view (A -> B -> A): that banner is gone too. A
  business change drops a finished banner (B212, B213); only a running export is kept
- Offline, permissions and the "nothing to ask" rules are unchanged

## Web (`apps/web/src/features/insights`), no API, contract, SQL or `openapi.yaml` change

`hooks/use-export.ts`: runs live in the mutation cache keyed per business (`mutationKey`
`["insights", "export", businessId]`) and read from the cache in the same render by the current key (`useMutationState` is only the
subscription, so the first render on B never holds A's runs), so "running" survives
a business change and a remount. `exporting` and `canExport` come from those runs; `onExport` and
`onRetryExport` check the same. Runs that ended before the business came into view are hidden
(`view.hidden`, the id of the newest ended run, set during render), so B never shows A's banner and
A shows no banner from a run that ended while B was in view. `sameAsk` (B213) stays.

## Out of scope

- Cancelling a running export, a progress bar, background export to Storage
- Showing a banner later for a run that ended while another business was in view
- Keeping a finished banner across a business change and back (A -> B -> A drops it)
- A notice on B that A's export still runs
- The phone's export (its own screen)
