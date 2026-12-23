# Acceptance: A notice kind the app does not know (B511)

Sources: `reference/v0-acceptance.md` F17 ("Every notification sent also shows in the notification
center; tapping it opens the job", "Turning a category off stops it at once"), `reference/product-spec.md`
F17 (in-app notification center, categories per role), `standards/api/http-contract.md` Versions
("old app versions keep working on `/v1`"). "Unknown kind" below is `category: "brand_new"`.
Lines marked (guard) hold today and must stay so.

## Client reads (`packages/shared`)

- [x] Given a route with `response.reads`, when the client gets an answer, then it is checked with `reads`; a route without it is checked with `schema`
- [x] Given a list with a known, an unknown and a known kind, when the client reads `listNotifications`, then all three rows come back in order, the unknown one with category `"unknown"` and its other fields kept, and `nextCursor` is kept
- [x] Given a row of an unknown kind with a field the app does not know, when the client reads it, then the field is dropped and the row stays
- [x] Given a row with no `category`, a `category` that is not text, or an unknown kind with a broken id, when the client reads the list, then it fails with `internal_error`
- [x] Given each known kind, when the client reads a row of it, then the category is unchanged
- [x] Given an unknown kind, when the client reads `readNotification`'s answer, then it succeeds with category `"unknown"`
- [x] Given settings with an unknown kind (also with an unknown `audience`), when the client reads `listNotificationSettings`, then every known row comes back unchanged and the unknown one is left out
- [x] Given settings with a known kind that has no switch in this app (`export_ready`), when the client reads them, then that row is left out and the rest come back
- [x] Given settings with a broken row of a known kind, when the client reads them, then it fails with `internal_error`

## The API stays strict

- [x] Given a route with `reads`, when a handler answers a value only `reads` takes, then the API answers 500 `internal_error`
- [x] Given the contract, when `response.schema` of `listNotifications`, `readNotification` and `listNotificationSettings` parses an unknown kind, or the word `"unknown"`, then it fails (guard)
- [x] Given the OpenAPI document, when a notice's `category` is read in `listNotifications` and `readNotification`, then its enum is exactly `notificationCategories`, without `"unknown"`, and its description says newer kinds may be added
- [x] Given the OpenAPI document, when a setting's `category` is read, then its enum is exactly `notificationSwitches` (guard)
- [x] Given `setNotificationSetting`, when the path has `"unknown"` or an unknown kind, then it is refused and nothing is sent (guard)

## Phone inbox

- [x] Given a notice of an unknown kind with a job title, when its row is made, then the title is "Notification · Rekey" and the subtitle is the business
- [x] Given a notice of an unknown kind with no job title, when its row is made, then the title is "Notification"
- [x] Given an unread notice of an unknown kind among others, when the inbox shows, then it is marked unread and counted
- [x] Given an unread notice of an unknown kind with a job, when the person taps it, then it is marked read and the Today tab opens
- [x] Given a notice of an unknown kind with no job, when the person taps it, then it is marked read and nothing opens
- [x] Given a notice of an unknown kind that has an `exportId`, when its row is made, then no export is read
- [x] Given a list with a job offer and an unknown kind, when Today lists the tech's offers, then the offer shows and the unknown kind makes no offer row

## Phone settings

- [x] Given an answer with a kind the app does not know, when settings show, then the known switches show as before
- [x] Given that answer, when the person turns a known switch off, then one change is sent, for that kind only
- [x] Given a saved choice of one kind, when another kind is changed in the database, then the first keeps its value (guard, pgTAP)

## Push

- [x] Given a press on a push of an unknown kind, also with an Accept action, when the app reads it, then no offer opens and nothing is sent (guard)
- [x] Given the push channels, when they are read, then their ids are exactly `job_offers`, `jobs` and `updates` (guard: an app shows no push on a channel it never made)

## Web panel

- [x] Given a list with an unknown kind between known ones, when the panel opens, then every row shows; the unknown one says "Notification", then its job and business, with its unread dot and no Download
- [x] Given a notice of an unknown kind that has an `exportId`, when the panel shows it, then no export is read

## Permissions

- [x] Given a caller who may not see the job of an unknown kind (`jobTitle` null), when the row shows on phone and web, then it names the business only, never the raw kind or the job's id

Who gets which notice, and business A never seeing B's, is the API's and does not change.

## Out of scope

- The API reading its own database rows of a kind it does not know, after a rollback (follow-up, see `shape.md`)
- Other enums in the contract (job status, permission keys)
- Asking the person to update the app; any new design
