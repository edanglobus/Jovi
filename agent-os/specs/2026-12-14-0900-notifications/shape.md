# Shape: Notifications API (B21)

## Scope

F17: every user has an in-app notification center and turns categories on or off per business.
A job offer to a tech is always on. This slice builds the `messaging` module: the center, the
category settings, a push port with a fake adapter, and the first sender: when the owner sends
offers (B13), each offered tech gets a `job_offer` notification and a push. The other categories
get their senders in B72; they all go through the same `messaging.record` check.

## Routes

| Method | Path                                      | Access      | Errors                                                          |
| ------ | ----------------------------------------- | ----------- | --------------------------------------------------------------- |
| GET    | `/v1/notifications`                       | `signed_in` | 400 `validation_failed`, 404 `not_found`                        |
| POST   | `/v1/notifications/{notificationId}/read` | `signed_in` | 400 `validation_failed`, 404 `not_found`                        |
| GET    | `/v1/notification-settings`               | `signed_in` | 400 `validation_failed`, 404 `not_found`                        |
| PUT    | `/v1/notification-settings/{category}`    | `signed_in` | 400 `validation_failed`, 404 `not_found`, 409 `category_locked` |

- `listNotifications`: query `businessId` (optional filter, ADR 0010: one list across
  businesses), `limit`, `cursor`. Answer `pageOf(notification)`, newest first: `id`,
  `businessId`, `category`, `jobId` (null when not about a job; the app opens it on tap),
  `createdAt`, `readAt`. A `businessId` the caller is not in is 404
- `readNotification`: no body. Answer `{ notification }` with `readAt` set (a second call keeps
  the first time). Another person's or an unknown one is 404
- `listNotificationSettings`: query `businessId`. Answer `{ settings }`: every category with
  `audience` (`tech` or `owner`), `enabled` and `locked`
- `setNotificationSetting`: body `businessId`, `enabled`. Answer `{ setting }`. `job_offer` is
  409 `category_locked`

## Decisions (autopilot, small and reversible)

- **Categories** come from product spec F17, as `notificationCategories` in `@jovi/shared`:
  tech `job_offer` (locked on), `job_reminder`, `job_changed`, `week_closed`; owner `job_taken`,
  `job_not_taken`, `job_closed`, `job_stuck`, `evening_summary`. Every user sees every category;
  the app shows those of the person's role (B74)
- **Settings are per business** (a tech in two businesses can mute one). No row = on
- **Off means nothing is written or pushed**: `messaging.record` reads the setting in the same
  statement that writes the notification, so turning a category off stops it at once. The center
  only holds what was sent
- **Who gets notified is decided by the database, not the caller**: `messaging.notify_offers`
  writes a `job_offer` for each open offer of the job that has none yet (needs `job.assign`).
  No route lets anyone write a notification for someone else
- **Push after commit**: dispatch publishes `OffersSent` on the event bus (in memory for now, its
  first listener) after the offers are saved; messaging records and pushes. A failed push is
  logged and never fails the offer. The center row is the source of truth
- **Push port**: `send({ userId, notificationId, category, jobId })`; text is the app's (B73 picks
  the words and device tokens). `PUSH_PROVIDER=fake` only; `expo` refuses until B73
- **Who still gets an offer push**: only techs who may still accept (`identity.accepter_ids`);
  an offer can outlive a membership (security review)
- **Tables**: the center has no `updated_at`/`deleted_at` (append-only but `read_at`, like
  `dispatch.job_offers`); B59-style erasure of a person's rows comes with B72
- **Read**: `readAt` is set once; the center row is never deleted by a route
- **Audit**: both tables go through `audit.capture_change`; nothing is personal

## Out of scope

- Senders of the other categories, evening summary too (B72), Expo push and device tokens (B73),
  the screens with the permission explainer and "notifications off" banner (B74),
  quiet hours and unavailable techs (B75)
- Unanswered offer alert (B22), 30-minute reminder (B23)
- An outbox that survives a crash between the offer and the push (the event bus's real adapter)
