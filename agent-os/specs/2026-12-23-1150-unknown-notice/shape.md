# Shape: A notice kind the app does not know shows as a plain notice (B511)

## Why

The app checks every answer with the same strict schema the API uses. A new kind in one row
(`job_added`, `invoice_email_failed`) fails the whole answer, so an app built before that kind shows
"failed" for the inbox, the settings, the tech's offers on Today (they read the same list) and the
web panel, until it is updated. This has to be in the first app builds: it can't be added to them later.

## Rule: the API is strict, the apps are tolerant

1. **Two schemas, one route.** `response` in `defineRoute` gets an optional `reads`: the schema the
   apps' client checks the answer with. Without it the client uses `schema`, as today.
   `mountRoute` and `openapi.yaml` use only `schema`, so the API still can't send a kind that is not
   in the contract (500), its handlers stay typed by the known kinds, and the document keeps its enum
2. **An unknown kind** is any text in `category` that is not in `notificationCategories`. The client
   turns it into the one value `"unknown"`, so every place that picks words or a screen must handle
   it or the types fail. Everything else in the row is still checked: a missing `category`, or a
   broken id or time, fails as today
3. **Settings rows** whose `category` is not a switch this app knows are left out of what the client
   answers, whatever else they hold. The app has no words for them, and a switch with no name is
   worse than none. A row of a known kind that is broken still fails

The app's types for a read row are `ClientNotification` and `ClientListedNotification`
(`category: NotificationCategory | "unknown"`). `Notification` and `ListedNotification` stay strict,
for the API.

## Contract

No new route, field or error code. `reads` is added to:

| Route                      | `reads`                                         |
| -------------------------- | ----------------------------------------------- |
| `listNotifications`        | page of rows, unknown kind becomes `"unknown"`  |
| `readNotification`         | the row, unknown kind becomes `"unknown"`       |
| `listNotificationSettings` | the list without switches the app does not know |

`setNotificationSetting` stays strict both ways: the app only sends, and gets back, a kind it knows.
In `openapi.yaml` a notice's `category` keeps its enum and gains a description: newer kinds may be
added, show one you don't know as a plain notice.

## What a plain notice is

- **Words**: "Notification", then the job title when the answer has one, and the business, laid out
  as every other row (phone "Notification · Rekey", web title "Notification", line "Rekey · Key Pro").
  Never the raw kind
- **Unread**: counts and shows its dot like any other. There is no count route: the phone counts rows
- **Press on the phone**: marks it read, then opens the Today tab when it has a job, nothing when it
  has none. The app can't tell if the kind is for a tech or an owner, and the job screens differ;
  Today works for both and is where most owner kinds go already
- **Web**: no button, no export read, as other plain rows

The words and the press are small choices, easy to change (no design has this row).

## Push

The API writes a push's words and names its channel, so the phone needs no word for the kind:

- Shown by the phone with the API's words. A press opens the app; only `job_offer` has buttons, so
  another kind never answers an offer (`readPress` ignores it already)
- Android does not show a push that names a channel the app never made. So a new kind uses one of
  the three channels there are (`job_offers`, `jobs`, `updates`); a test pins their ids, and a
  comment at `pushChannels` says why

## Saving settings

A save is one `PUT` for one kind and one row in `messaging.settings`; the app never sends the whole
list. So a kind the app leaves out keeps its saved value. Guarded by tests, no code change.

## Not in this item

The API also reads its own database rows with the strict enum (`notifications.repo.ts`), so an API
rolled back past a new kind fails on rows of that kind. That is `modules/messaging`, which #804
changes now: a follow-up row for the backlog.

## Touches

`packages/shared/src/contract` (`route.ts`, `client.ts`, `messaging.ts`, tests), `packages/shared/src/index.ts`,
`apps/api/openapi.yaml`, `apps/api/src/platform/http` (test only), `apps/mobile/src/features/notifications`,
`apps/mobile/src/features/tech-job` (`offer.ts`), `apps/mobile/src/i18n`,
`apps/web/src/features/notifications`, `apps/web/src/features/shell` (test), `apps/web/src/i18n`,
`supabase/tests/notifications.sql` (guard), `agent-os/standards/api/http-contract.md`. No tables, no migration.
