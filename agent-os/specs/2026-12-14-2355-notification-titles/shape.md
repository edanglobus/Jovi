# Shape: Notification rows show the job title and business name (B141)

## Scope

Follow-up of B74 (spec `2026-12-14-2140-notification-center`, "Out of scope": job title and
business name on rows). The notification list route answers each notification's business name
and job title; the inbox row shows them like the approved design
`design/mobile/new-technician-life-and-notifications/notifications-inbox-default.png`
(`150:7968`): first line "<category words> · <job title>", second line the business name.

"Job title" is the job's type name (`jobs.job_types.name`, e.g. "Lockout"): jobs have no title
column, and the offer card and tech job screen already show the type name as the job's heading.

## Routes

Changed: `GET /v1/notifications` (`listNotifications`, `packages/shared/src/contract/messaging.ts`).
Same method, path, access (`signed_in`), query and errors (400 `validation_failed`, 404
`not_found`). Only the answer grows: `pageOf(listedNotificationSchema)` in place of
`pageOf(notificationSchema)`, where

```ts
/** A notification as the center lists it: with the words its row shows (B141). */
export const listedNotificationSchema = notificationSchema.extend({
  businessName: z.string().describe("The name of the business it came from"),
  jobTitle: z
    .string()
    .nullable()
    .describe("The job's type name; null with no job, or when the caller may not see the job now"),
});
export type ListedNotification = z.infer<typeof listedNotificationSchema>;
```

Exported from `packages/shared/src/index.ts` next to the messaging lines. `readNotification`
and the internal `Notification` (push, timers) stay as they are. Run `pnpm contract` and commit
`apps/api/openapi.yaml` in the **first build commit** with the handler: a changed answer on an
existing route fails typecheck (pre-commit hook) until the handler returns the fields (learning
B83).

## Database

New migration `supabase/migrations/<ts>_notification_titles.sql`, no table change:

- `identity.business_name(business uuid) returns text`: the door for the name, never null (the page already keeps deleted businesses out). Granted to no one
- `jobs.title_seen_by_caller(business uuid, job uuid) returns text`: the job type name, or null
  when the caller may not see the job now. Same rule as `jobs.jobs` RLS plus open offers:
  - `platform.can(business, 'job.view_all')` (owner): any live job of the business
  - the job's own tech (`tech_id = auth.uid()`) while it is active (`accepted`, `on_the_way`,
    `arrived`), as `jobs_read_given` / `jobs.work_view`
  - a tech with an open offer on it (`dispatch.job_offers.answer is null`, job `offered`)
  - otherwise null: a declined, taken or canceled offer, a closed or canceled job, a deleted job
    or job type. Granted to no one; only the definer function below calls it
- `messaging.notifications_page` replaced (`create or replace`, same signature and grants): each
  row adds `business_name` and `job_title` from the two doors. Rows of businesses the caller
  left are already out (`platform.my_business_ids()`, read live), so a removed or disabled tech
  gets no row and no name. `messaging.notification_answer` (used by push and timers) is unchanged
- Messaging reads other modules' data only through these doors (`standards/api/modules.md`)

Not personal data: the type name and business name are `personal = false` in `audit.columns`.
Never the customer, address, notes or money.

## API

`apps/api/src/modules/messaging`: `notifications.repo.ts` `page` parses the two new fields;
`application/center.ts` `listNotifications` answers `ListedNotification[]`; the route is
unchanged otherwise. No change in `apps/api/src/modules/jobs` (open PR #143 owns it).

## App

`apps/mobile/src/features/notifications`: `inbox.ts` builds rows from `ListedNotification`:
`title` = category words, plus " · " and the job title when there is one; new `subtitle` = the
business name. `NotificationRow` shows the subtitle under the title (muted, one line,
ellipsis). Long titles wrap to two lines. One new i18n key, `notifications.rowTitle` ("{category} · {job}"), so the separator is text, not code.

## Decisions (autopilot, small and reversible)

- **Strict job title**: shown only while the caller may see the job now (the instruction for
  this item and 8.6 "Tech: see jobs own only"). A tech's declined or taken offer row then reads
  "Job offer" with the business name only. See question 1
- **Business name always shows**, also for people in one business (the design shows it)
- Read answers (`readNotification`) stay small; the app keeps the row it already has

## Out of scope

- The design's extra row text: "expired at 10:43 AM", job number "J-1847", amounts
  ("Settle-up ready · $112.00"), message text ("Mike: gate code changed"), "Rapid Plumbing
  joined": those categories and fields don't exist yet (B74 product question 1)
- Titles and names in push messages (B73)
- Business names on the settings chips (B80)
- The 24-hour rule after close (B25): when it lands, `jobs.title_seen_by_caller` follows it

## Product questions (needs-edan)

1. Should a tech still see the job type ("Lockout") on an offer they declined, or$
   that someone else took? We hide it (they no longer hold the job); showing it would leak only
   the type name, never the customer or address
