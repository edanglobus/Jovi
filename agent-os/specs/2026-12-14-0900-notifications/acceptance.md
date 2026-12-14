# Acceptance: Notifications API (B21)

Sources: `reference/v0-acceptance.md` F17 ("Turning a category off stops it at once. A job offer
to a tech cannot be turned off"; "Every notification sent also shows in the notification center;
tapping it opens the job"), Security ("A user of business A never gets a row of business B"),
`reference/product-spec.md` F17 (categories per role, in-app notification center,
`notification_preferences` per user and category). Database lines become pgTAP in
`supabase/tests/notifications.sql`; the rest vitest.

## Database

- [ ] Given a tech with open offers on a job, when the offers are notified, then each offered tech gets one `job_offer` notification for that job, and notifying again adds none
- [ ] Given a tech who turned every category off, when they get an offer, then the `job_offer` notification is still written
- [ ] Given a category turned off, when a notification of it is recorded, then nothing is written; turned on again, the next one is written
- [ ] Given a caller without `job.assign`, when they notify offers, then the database refuses
- [ ] Given notifications of two people in two businesses, when a user lists theirs, then they get only their own, newest first, and can filter by business
- [ ] Given another person's notification, when a user marks it read, then the answer is not found and it stays unread; their own gets a read time that a second call keeps
- [ ] Given `job_offer`, when someone turns it off, then the answer is locked and nothing is saved
- [ ] Given a business the caller is not in, when they read or change its settings, then the answer is not found
- [ ] Given signed-in users, when they read the tables directly, then they see only their own rows and can't write
- [ ] Given a notification and a setting, when the audit log is read, then both are there
- [ ] Given the new functions, when their grants are checked, then only the API role runs the API's ones and `messaging.record` is run by no role

## API

- [ ] Given a user, when they list notifications, then they get 200 with a page, newest first, each with its job id, and a cursor
- [ ] Given a business filter the caller is not in, when they list, then the answer is 404
- [ ] Given their notification, when they mark it read, then the answer is 200 with `readAt`; another person's is 404
- [ ] Given a user, when they get settings for a business, then every category comes with audience, enabled and locked, and `job_offer` is locked on
- [ ] Given a category, when they turn it off, then the answer is 200 with enabled false; `job_offer` is 409 `category_locked`; an unknown category is 400
- [ ] Given a business the caller is not in, when they get or change its settings, then the answer is 404

## Sending

- [ ] Given offers sent to two techs, when the offer route answers, then each tech got one push with the job id, and their center holds the notification
- [ ] Given the push adapter fails, when offers are sent, then the offer route still answers 201 and the failure is logged
- [ ] Given `PUSH_PROVIDER=expo`, when the push sender is made, then it refuses until its adapter is built (B73)

## Out of scope

- See `shape.md`
