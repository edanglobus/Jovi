# Shape: a time limit on calls, offline writes say so (B604)

Approved sources: the B604 backlog row, `../2026-12-24-0733-web-late-refusals/` (#896, "Not in this spec"),
`../2026-12-15-0715-offline-moves/` (the phone's queue). No new route, contract, table, permission or look.

## Today

- `createApiClient` (`packages/shared/src/contract/client.ts`) waits for ever for the token, the answer and its body.
  Every API call of web and phone goes through its `call`, the web's session calls too
- Web: TanStack Query's default `networkMode` ("online") pauses a mutation pressed offline: no call, no error, button off.
  Only `use-get-started.ts` sets `"always"`. Writes without `useMutation` fail at once already
- Phone: nothing sets TanStack's `onlineManager`, so it always counts as online. Offline, `fetch` fails at once and
  each screen says its own words. It lacks only the time limit

## The time limit (shared, one place)

- `API_LIMIT_MS = 35_000` in `client.ts`. Cloud Run ends every request at 30 s (`infra/terraform/modules/api-service`),
  so no answer can start later, and exports, PDFs and erase need no longer limit of their own
- Three waits: the token and the answer with this limit, then the body. A good answer's body has `BODY_LIMIT_MS = 120_000`,
  so a big export file on a slow line isn't cut while the API was quick; a refusal's body keeps the 35 s. (React Native may give the answer only with its body: one wait there)
- A wait that ends gives what no network gives today: `service_unavailable`, no `status`, the timeout as `cause`. No
  new code: the phone's queue, `mayHaveWorked` and every screen know this one. A refusal (4xx, 5xx) whose body hangs
  keeps its `status`, as with a body that can't be read. On a 401 the web ends a tab's session at once, before the body;
  a remembered one ("Stay logged in") refreshes after it, as today
- Token too late: nothing is sent, not later either. A token read that throws does what it does today
- Answer or body too late: the request is aborted (`signal`, new in `ApiRequest`) and a later answer is dropped, a late 401 too
- `withinLimit` moves from `features/auth/web-session.ts` to `packages/shared/src/within-limit.ts`. The web keeps its
  export with its 10 s default, so log in, log out and the logo step keep their shorter limits

## Offline on the web (one place)

`mutations: { networkMode: "always" }` in the default options of `createQueryClient` (`apps/web/src/query-client.ts`, from
#905). The call runs, `fetch` fails at once, and the screen shows its words for no answer. Reads stay as
they are: paused offline, with the page's own offline state. A mutation is never tried again by itself, as today.

## Words after a write with no answer

It may have worked. Trying again is as safe as after a lost connection today: routes with an idempotency key get the
same key where the screen keeps it. Most words already claim nothing. These say it did not happen, so they change:

| Key                                        | New words                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| Web `newJob.offers.offline`                | The job was created, but we can't tell if it was sent: no connection.             |
| Web `newJob.assign.offline`                | The job was created, but we can't tell if it was assigned: no connection.         |
| Phone `newJob.offers.offline`              | The job was created, but we can't tell if the offers went out: no connection.     |
| Phone `newJob.assign.offline`              | The job was created, but we can't tell if {name} got it: no connection.           |
| Phone `board.cancel.offline`               | No change was confirmed. Reconnect, then check the connection to send it again.   |
| Phone `customers.edit.offline`             | No connection, so we can't tell if it saved. Try again.                           |
| Phone `team.join.offlineJoin`              | No connection, so we can't tell if you joined. Try again when you're back online. |
| Phone `techJob.handBack.offline.body`      | Reconnect, then give the job back again. No change was confirmed.                 |
| Phone `estimates.noInternet`               | No internet. No change was confirmed                                              |
| Web `ui.noAnswer`, phone `common.noAnswer` | We can't tell if this worked. Check your connection and try again.                |
| Web `jobs.cancel.noAnswer`                 | We can't tell if it was canceled. Check your connection and try again.            |
| Web `money.settle.unsure`                  | We can't tell if the settlement went through                                      |
| Phone `money.settle.unsureWith`            | We can't tell if the settlement with {name} went through                          |

The first is one shared line per app: a job edit, a money correction, set up techs and an open settle up on the web; an
accepted offer (in place of `techJob.acceptOffline`), a notification switch and an open settle up on the phone. The two
settlement lines show when the step was closed before its answer. After any failed settle up the web reads the balances
again, as the phone does.

## The phone's queue stays as it is

No file of it changes. A move or close that gets no answer in time is what a lost connection is today: the move is
saved and sent again (a 409 reads the job), the close keeps its key, a round stops and the next one tries again. New is
only that a hung call ends, so it no longer holds the round.

## Decisions (Autopilot default, Edan can change)

- **35 seconds** (120 for a good answer's body), for all calls: just over the API's own 30. A shorter one would call slow work lost while it still runs
- **The same code as no network.** So the phone's offline bar can show after a hung call, as it does now when the API
  is down; the next answer takes it away
- **The new words** in the table

## Keep in mind

- Starts on top of #905: merge `pre-develop` after it lands. Until then `query-client.ts` doesn't exist
- Phone bundle: about 22 KB left. Only the shared client, a few strings and three small checks grow it: no new package
- Clear every timer when its wait ends; `AbortController`, not `AbortSignal.timeout` (the phone may lack it)
- A read that hangs is still tried again (web 3 times, phone once), so its error can take minutes. Today: never

## Not in this spec

- File uploads (job photos, logos) go straight to Storage, not through the API client: a hung one has no limit yet,
  except the logo's 20 s in Set up. A follow-up row
- Supabase log in calls, and the phone's `within` (`features/notifications/step-cap.ts`), a twin of `withinLimit`: #912
  works in that folder

## Overlaps

- #905: `query-client.ts` (planned on top). #910 and #912: other keys of the phone's `en.ts`
- #909 to #912: no other file. #916 and #917: none

## Touches

`packages/shared/src` (`contract/client.ts`, `within-limit.ts`, `index.ts`), `apps/web/src/query-client.ts`,
`apps/web/src/features/auth/web-session.ts`, `apps/web/src/api.ts`, web `jobs`, `money`, `setup`, `ui` and `dashboard`,
phone `tech-job/offer.ts`, `money/settle.ts` and `notifications/settings.ts`, `apps/web/src/i18n/en.ts`, `apps/mobile/src/i18n/en.ts` (own keys), tests that
hold the old words, `agent-os/standards` (`api/http-contract.md`, `web/app.md`). No DB tables.
