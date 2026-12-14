# Acceptance: Web dashboard live through Supabase Realtime (B122)

Source: product spec F7 ("Live via Supabase Realtime. Same screen on the owner web"),
`reference/v0-acceptance.md` F3 ("The owner sees the change on the board within 5 seconds
without refresh"), backlog B20 ("realtime under 5 s"). Logic in `features/dashboard/live.ts`
(node tests), the hook with a fake `LiveJobs` (`*.dom.test.tsx`), the DB in pgTAP.

## Subscribe

- [ ] Given the dashboard shows business A, when it mounts, then it watches job changes of business A only
- [ ] Given the dashboard is watching, when the person leaves the dashboard, then the watch stops
- [ ] Given the dashboard is watching, when the person logs out, then the watch stops and no new one starts
- [ ] Given no business giving `job.view_all`, when the dashboard shows, then nothing is watched
- [ ] Given no Supabase in config, when the dashboard shows, then the watch stays down and the board is asked every 4 s

## Live changes (F3: within 5 seconds)

- [ ] Given the watch is live and the tab visible, when a job of the business changes, then the board is asked again at once
- [ ] Given the watch is live and balances are shown, when a job changes, then balances are asked again with the board
- [ ] Given an event with a row payload, when it arrives, then nothing from the payload is used (only the ask again)
- [ ] Given the board was just asked for an event, when 4 more events come within 1 second, then the board is asked once more at the end of that second, not 4 times
- [ ] Given the tab is hidden, when a job changes, then the board is not asked until the tab is visible, then it is asked once
- [ ] Given the board answered 403 or 404, when a job changes, then the board is not asked

## Poll fallback

- [ ] Given the watch is connecting or down and the tab visible, when time passes, then the board is asked every 4 s
- [ ] Given the watch is live and the tab visible, when time passes with no event, then the board is asked every 60 s, not every 4 s
- [ ] Given the watch was connecting or down, when it becomes live, then the board is asked once at once
- [ ] Given the watch is live, when it goes down, then the 4 s poll starts again
- [ ] Given the tab is hidden, when time passes, then the board is not asked (live or not)

## Database (pgTAP)

- [ ] Given the migrations ran, when the `supabase_realtime` publication is read, then it holds `jobs.jobs` exactly once
- [ ] Given the migrations ran, when `jobs.jobs` is read, then its replica identity is still default

## Permissions

- [ ] Given owner A, when they read `jobs.jobs` as `authenticated`, then they see business A's jobs and none of business B's (the rows Realtime may send them)
- [ ] Given a tech of A without `job.view_all`, when they read `jobs.jobs`, then they see only jobs given to them
- [ ] Given `anon`, when it reads `jobs.jobs`, then it is refused

## Out of scope

- Phone app board on Realtime (mobile still polls; own backlog row if wanted)
- Realtime for offers, ledger and balances tables (60 s check covers them on the web)
- Showing a "live" or "connecting" mark on the page (no design for it)
- Calendar page live updates (B104 owns it)
- Any change to `/v1/board`, `jobs.jobs` columns, policies or grants, the access token hook
