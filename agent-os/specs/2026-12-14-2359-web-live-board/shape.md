# Shape: Web dashboard live through Supabase Realtime (B122)

## Scope

Product spec F7: "Live via Supabase Realtime. Same screen on the owner web". B100 asks `/v1/board`
every 4 s. This item makes the web dashboard follow `jobs.jobs` changes through Supabase Realtime
and keeps the poll only as a fallback. No API, contract or table change; one migration adds
`jobs.jobs` to the `supabase_realtime` publication.

## How it works

1. **Port** `LiveJobs` (`features/auth/live-jobs.ts`, exported from `features/auth/index.ts`):
   `watch(businessId, { onChange, onStatus }) => stop`. Status is `connecting | live | down`.
   The Supabase adapter sits in `supabase-auth-client.ts` (still the only web file importing
   supabase-js) and uses the same client, so the channel carries the tab's session token and
   follows its refresh. It subscribes to `postgres_changes` (`*`) on schema `jobs`, table `jobs`,
   filter `business_id=eq.<id>`. No Supabase in config: a port that stays `down` (poll goes on).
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
  changes send no `jobs.jobs` event the owner may see: a soft-deleted job leaves `jobs_read` (no
  event passes RLS), offer rows and ledger moves live in other tables, and a reconnect gap loses
  events. A check each minute bounds those at 60 s for 1/15 of the requests
- **Back to live** (`connecting`/`down` -> `live`): ask once at once, to catch what the gap missed
- **Bursts**: the first event asks at once; more events within 1 s give one more ask at the end
  of that second (a close writes several rows). Still under 5 s
- **Hidden tab**: no ask while hidden (as B100); an event while hidden asks once when the tab
  shows again. The channel stays open while hidden (cheap; avoids a reconnect gap)
- **Lost access** (403/404): no poll, and events do not ask (as B100 `refreshEvery`)

## Database

- New migration `<ts>_jobs_realtime.sql`: in a `do` block, create the publication
  `supabase_realtime` only when it is missing (plain Postgres in `scripts/db-test.sh`; Supabase
  always has it, empty by default), then `alter publication supabase_realtime add table
jobs.jobs` only when the table is not in it yet. Running it twice changes nothing
- No table DDL, no replica identity change (default: a delete event carries the key only), no
  grant or policy change. Realtime checks each event against the existing `jobs_read` /
  `jobs_read_given` policies as the subscriber, so a business only gets its own rows even with
  another business id in the filter
- pgTAP `supabase/tests/jobs_realtime.sql`: table in the publication once, replica identity
  default, RLS still filters by business

## Feasibility checked

- Business id: the dashboard already picks it from the token (`useBusinesses`,
  `dashboardBusiness`)
- RLS: `authenticated` has `usage` on schema `jobs` and `select` on `jobs.jobs`; `jobs_read`
  uses `platform.my_business_ids_with('job.view_all')` (granted to `authenticated`, reads
  `auth.uid()`), which Realtime's RLS check sets from the subscriber's token
