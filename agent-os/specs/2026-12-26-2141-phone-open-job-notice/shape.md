# Shape: the added job notice says the customer has an open job, on the phone (B707)

Source: v0-acceptance F17 (the notification center) and F1 "If the phone already has an open job, a warning shows".
The web says it since B438 (`2026-12-25-1900-owner-sees-added-by`); this is the phone half of B694.

## Today

The API already sends `addedJob.customerHasOpenJob` on a `job_added` row, and the web shows it. The phone's
`inbox.ts` never reads `addedJob`, so its row says only "Job added by a tech · Rekey" and "Key Pro, 10:00 AM".

## The change

- Words, the same as the web's `notifications.hasOpenJob`: "This customer already has an open job"
- `InboxRow` gets an optional `hint`, set when `notification.addedJob?.customerHasOpenJob` is true
- `InboxScreen` puts it at the end of the row's one line: "Key Pro, 10:00 AM · This customer already has an open job".
  `ListRow` reads the title and that line aloud, so VoiceOver says it too
- What a tap does stays as it is (B584): Owner job opens

Nothing moves to `@jovi/shared`: the rule is one yes or no the API decides, and `addedJob` is null on every other kind
and for anyone who may not see every job (its contract in `messaging.ts`). Words live in each app's `en.ts`.

## Default (autopilot)

The design (`notifications-inbox-default.png`) has no such row. Autopilot default (Edan can change): the words end the
row's gray line, no new line, color or icon.

## Out of scope

- The tech's name in the title ("Dani Reyes added a job"), as the web has: the phone keeps "Job added by a tech"
- The push's words; any API, contract or web change

## Touches

`apps/mobile/src/features/notifications`, one line in `apps/mobile/src/i18n/en.ts`. No table.
