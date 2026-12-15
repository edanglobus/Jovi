# Shape: Web dashboard live through Supabase Realtime (B122)

## Scope

Product spec F7: "Live via Supabase Realtime. Same screen on the owner web". B100 asks `/v1/board`
every 4 s. This item makes the web dashboard follow job changes through Supabase Realtime and
keeps the poll only as a fallback. No API or contract change; one migration adds a signal table
`jobs.board_changes` (fed by a trigger on `jobs.jobs`) and publishes only it.

## How it works

1. **Port** `LiveJobs` (`features/auth/live-jobs.ts`, exported from `features/auth/index.ts`):
   `watch(businessId, { onChange, onStatus }) => stop`. Status is `connecting | live | down`.
   The Supabase adapter sits in `supabase-auth-client.ts` (still the only web file importing
   supabase-js) and uses the same client, so the channel carries the tab's session token and
   follows its refresh. It subscribes to `postgres_changes` (`*`) on schema `jobs`, table
   `board_changes`, filter `business_id=eq.<id>`. No Supabase in config: a port that stays `down` (poll goes on).
   `getWebAuth().liveJobs` gives it; tests pass a fake
2. **Payload ignored**: any event only marks the dashboard's board and balances queries stale
   (TanStack Query `invalidateQueries`). The app shows, the API decides; nothing is read from
   the row (it also never reaches the screen or logs)
3. **Pure module** `features/dashboard/live.ts`: which poll interval (`pollEvery`), whether an
   event asks now or later (`onJobChange`, throttle), and whether a status change asks once
   (`onLiveStatus`). Plain `.ts`, tested in node
4. **Hook** `features/dashboard/hooks/use-live-board.ts`: starts `watch` when a business is
   picked, stops it on unmount, business change and log out (businesses become empty). The
   page and `use-dashboard.ts` stay thin: `use-dashboard.ts` takes the interval from the hook

## Decisions (autopilot, small and reversible)

- **Poll while not live** (`connecting`, `down`): every 4 s, as B100 (B20 "under 5 s")
- **Poll while live: slowed to 60 s, not stopped** (`DASHBOARD_LIVE_CHECK_MS`). Some board
  changes send no signal: offer rows and ledger moves live in other tables, and a reconnect gap
  loses events. A check each minute bounds those at 60 s for 1/15 of the requests. Soft deletes
  do send one (the trigger fires on any `jobs.jobs` write)
- **Back to live** (`connecting`/`down` -> `live`): ask once at once, to catch what the gap missed
- **Bursts**: the first event asks at once; more events within 1 s give one more ask at the end
  of that second (a close writes several rows). Still under 5 s
- **Hidden tab**: no ask while hidden (as B100); an event while hidden asks once when the tab
  shows again. The channel stays open while hidden (cheap; avoids a reconnect gap)
- **Lost access** (403/404): no poll, and events do not ask (as B100 `refreshEvery`)

## Database

- **Not `jobs.jobs`** (security review): Realtime sends whole rows (address, notes, custom
  fields, customer, price, tech) to any subscriber RLS lets read them, techs too through
  `jobs_read_given`, and the `jobs` schema is not in the Data API. That opens a new client path
  to personal columns (ADR 0011)
- New migration `<ts>_jobs_realtime.sql`: table `jobs.board_changes (business_id pk -> identity.
businesses, changed_at)`, one row per business. Trigger `signal_board_change` (after insert,
  update or delete, each row) on `jobs.jobs` upserts it; its function is `security definer` with
  `search_path = ''` and no execute grant. RLS on, `board_changes_read` for `authenticated` with
  `platform.my_business_ids_with('job.view_all')` (same people as `jobs_read`); `select` only.
  No audit trigger (no id, no personal data; the job write itself is audited)
- Publication: create `supabase_realtime` only when missing (hosted Supabase owns it; only plain
  Postgres CI needs this), then add `jobs.board_changes` only when not in it. Idempotent
- Every job write in a business now updates the same row, so job writes of one business wait on
  each other until commit. Fine for the pilot (2-3 techs); a busy business would want a
  statement trigger or an append-only signal
- pgTAP `supabase/tests/jobs_realtime.sql`; fixture line in `business_isolation.sql`; named
  exception in `audit_log.sql`

## Feasibility checked

- Business id: the dashboard already picks it from the token (`useBusinesses`,
  `dashboardBusiness`)
- RLS: `authenticated` has `usage` on schema `jobs`; `board_changes_read` (like `jobs_read`)
  uses `platform.my_business_ids_with('job.view_all')` (granted to `authenticated`, reads
  `auth.uid()`), which Realtime's RLS check sets from the subscriber's token
