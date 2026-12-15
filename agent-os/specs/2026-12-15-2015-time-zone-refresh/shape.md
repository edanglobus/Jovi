# Shape: Phone refreshes the business time zone (B222)

## Scope

B164 added a member route (`getBusinessTimeZone`) that reads the zone live, so a tech gets the
new zone "at once" after the owner changes it (B164 acceptance; product spec "Data and ops":
time in UTC, shown in the business time zone). The phone still holds old answers:

- Customer card (`customers/hooks/use-customer.ts`): key `["businessTimeZone", businessId]`,
  the app default `staleTime` of 30 s, and no reread when the app comes back to the front
  (TanStack's focus check does not see a phone app, see `shell/hooks/use-app-active.ts`)
- New job (`new-job/hooks/use-business-time-zone.ts`): reads `getBoard` with a one-hour
  `staleTime`, so an owner who just changed the zone books jobs in the old one for up to an hour

Board, calendar, My schedule, history and search take the zone from their own answers, which
already reread (polling or `staleTime: 0`): no change there.

## Code (phone only, no API, no database, no screen change)

- `features/shell`: one shared hook `useBusinessTimeZone(businessId)` (moves down from the
  customer card): key `["businessTimeZone", businessId]`, `staleTime: 0`, rereads when
  `useAppActive()` turns true. Its rules sit in a pure helper (`shell/time-zone.ts`) so vitest
  can test them: the query options, "reread on coming to the front", and the answer kept:
  - a failed or offline reread keeps the last zone read (TanStack keeps `data` on error)
  - 404 `not_found` (member disabled or business removed) answers no zone, so the card falls
    back to `cardTimeZone`'s phone zone, else UTC
- Customer card: uses the shell hook; `cardTimeZone` stays as is
- New job: same freshness for its own read (`staleTime: 0`, reread on coming to the front). Its
  source stays `getBoard` (issue #168 decides it)
- Shell door (`index.ts`) exports the hook

## Decisions (autopilot, small and reversible)

- **Reread, not push**: a zone changes almost never; one tiny read when a screen opens or the
  app comes to the front is cheaper than a realtime channel, and needs no API change
- **Keep the last zone on a failed reread**: showing the phone's zone because the network
  blinked would move dates; the last business zone is right far more often
- **Drop it on 404**: the person may no longer see that business; keep no data of it (ADR 0010)

## Out of scope

- Pushing the change to phones at once (realtime or a notification)
- New job's zone source for roles without `job.view_all` (issue #168, Edan)
- Other screens still on the phone's zone (offers, inbox, money lines): row from B164
- A screen to edit the business details on the phone (B113 is the API)
- ETag and 304 on rare reads (B179)
