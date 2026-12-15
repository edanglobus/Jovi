# Acceptance: Notification rows show the job title and business name (B141)

Sources: `reference/v0-acceptance.md` F17 ("Every notification sent also shows in the
notification center; tapping it opens the job") and Security ("A user of business A never gets
a row of business B"), `reference/product-spec.md` F17 (in-app notification center) and 8.6
("See jobs: Tech own only"; customer details only on the tech's own active job), the approved
inbox design (`150:7968`). DB lines are pgTAP in `supabase/tests/notifications.sql`; API lines
vitest in `messaging.routes.test.ts` and `center` tests; app lines vitest in
`apps/mobile/src/features/notifications/inbox.test.ts`.

## Database (`messaging.notifications_page`)

- [x] Given an owner with a notification about a job, when the page is read, then the row has the business name and the job's type name
- [x] Given a tech with an open offer notification, when the page is read, then the row has the job's type name
- [x] Given a tech holding the job (accepted, on the way, arrived), when the page is read, then the row has the job's type name
- [x] Given a tech whose offer was declined or taken by another tech, when the page is read, then the row's job title is null and the business name is there
- [x] Given a tech whose job is done or canceled, when the page is read, then the row's job title is null
- [x] Given a notification with no job (week closed, evening summary), when the page is read, then the job title is null and the business name is there
- [x] Given a deleted job, when the page is read, then the job title is null
- [x] Given a job whose job type was deleted, when the page is read, then the job title is null
- [x] Given a row, when the page is read, then it carries no customer name, phone, address, notes or amount

## API (`GET /v1/notifications`)

- [x] Given notifications with a business name and job title, when the list is asked, then each item answers `businessName` and `jobTitle` as the database gave them, and the answer matches the contract
- [x] Given a notification the caller may no longer see the job of, when the list is asked, then `jobTitle` is null and the rest is unchanged

## App (inbox rows)

- [x] Given a notification with a job title, when its row is made, then the title is the category words, " · " and the job title (`notifications.rowTitle`)
- [x] Given a notification with no job title, when its row is made, then the title is the category words only
- [x] Given any notification, when its row is made, then the second line is its business name

## Permissions

- [x] Given a person in business A and B, when the page is read with a filter on A, then no row, business name or job title of B comes back
- [x] Given a tech removed or disabled in business A, when the page is read, then no row of A comes back (no name, no title)
- [x] Given a tech whose membership was removed, when the page is read, then no row of that business comes back (no name, no title)
- [x] Given a deleted business, when a member reads the page, then no row of it comes back (no name, no title)
- [x] Given a tech in business A, when the page is read, then no job title of a job given to another tech of A comes back

## Out of scope

- See `shape.md`
