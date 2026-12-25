# Acceptance: a helpful empty notifications panel on the web (B331)

Source: B331, `design/v4/empty-states/phone-notifications.png` and the phone's lines in `2026-12-24-0642-phone-last-screens-v4`.

## Panel

- [x] Given no notifications and every permission, when the panel opens, then it says "No notifications yet" and "You hear from us when" with a tech takes a job, a job is closed, a tech gives a job back, you get a job offer and a job changes, each once with its line, and nothing about a week
- [x] Given the empty panel, when it shows, then it has no button and no link
- [x] Given one notification, or a list that is loading or failed, when the panel shows, then "You hear from us when" is not there

## Permissions

- [x] Given `job.view_all` but not `balance.view_all` or `job.accept`, when the empty panel shows, then only the first three rows show, and "A job is closed" says nothing about an amount
- [x] Given `job.view_all` in one business and `job.accept` in another, when the empty panel shows, then all five rows show, each once
- [x] Given none of these actions, when the empty panel shows, then it says "No notifications yet" with no card

WQ23 of `2026-12-21-0026-web-big-export-queue` stays true, its test unchanged.

## Out of scope

- Notification settings on the web, and a link to them
- The phone's inbox; the rest of B331 (phone history, settle-ups, no match)
- Any change to the loading, failed, offline or unread looks
