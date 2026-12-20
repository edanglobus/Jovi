# Acceptance: The tech's canceled job view (B244)

Sources: backlog B244; issue #327 (Edan, 2026-12-18); `reference/product-spec.md` F1, F17, 8.6;
`reference/v0-acceptance.md` (a canceled close creates no money moves); B108 spec
`../2026-12-15-1700-cancel-taken-job/`; B161 spec `../2026-12-15-0552-erase-cancel-reason/`.
Design: `design/mobile/new-settle-ups-job-share-and-give-backs`, Job / Canceled by owner /
Default (`208:8730`). Database lines are pgTAP in `supabase/tests/canceled_view.sql`; API lines
vitest in `apps/api/src/modules/jobs/` and `packages/shared/src/contract/jobs.test.ts`; app
lines vitest in `apps/mobile/src/features/tech-job/canceled.test.ts`.

## Database

- [ ] Given a tech's accepted job the owner canceled with a reason, when the tech reads its canceled view, then it answers found with the number, the business name, the job type name and icon, the start, the cancel time and the reason word for word
- [ ] Given a canceled now job (no scheduled time), when the tech reads its canceled view, then the start is when the job was made
- [ ] Given a canceled job whose customer was erased, when the tech reads its canceled view, then it answers found with no reason
- [ ] Given a canceled view, when it is read, then it holds no customer name, phone, address, notes, amount or shares
- [ ] Given a job the tech closed themselves as customer canceled, when they read its canceled view, then it answers not found
- [ ] Given an accepted, a done or a deleted job of the tech, when they read its canceled view, then it answers not found
- [ ] Given `jobs.canceled_view`, when its grants are checked, then only `jovi_api` can run it

## API

- [ ] Given the owner canceled a tech's job, when the tech sends `GET /v1/jobs/{jobId}/canceled`, then the answer is 200 with the canceled job
- [ ] Given a job that is not canceled, or no such job, when the tech asks, then the answer is 404 `not_found`
- [ ] Given a bad job id or business id, when it is sent, then the answer is 400 `validation_failed`

## App

- [ ] Given a canceled job, when the view is built, then the header is "#{number} · {business name}", the title "Job canceled" and the line "{job type} · {when}"
- [ ] Given a start or cancel time on the phone's today, when the view is built, then it says "Today {time}" for the start and "{time}" for the cancel; on another day, the date and time
- [ ] Given a reason "Customer canceled", when the view is built, then the card says "Canceled by {business name}" and "{time} · Reason: Customer canceled."
- [ ] Given a reason that ends in ".", "!" or "?", when the view is built, then no second period is added
- [ ] Given no reason, when the view is built, then the card line is the time only
- [ ] Given the view, when it shows, then the rows say Money "No money moves", Schedule "Removed from your day", Customer "Hidden after cancel"
- [ ] Given the job screen's work call answers `not_found`, when it ends, then the canceled call is made with the same business and job
- [ ] Given the canceled call answers, when the screen shows, then it shows the canceled view; when it answers 404 or fails, then it shows "This job is no longer yours or it was closed."
- [ ] Given the work call answers `permission_denied`, when it ends, then no canceled call is made and the old message shows
- [ ] Given the canceled view, when the tech presses Back to Today, then the Today tab opens

## Permissions

- [ ] Given the owner of business A canceled tech X's job, when tech Y of business A asks for it, then the answer is not found
- [ ] Given a person of business B, when they ask for business A's canceled job, then the answer is not found (404, and not found in the database)
- [ ] Given someone without `job.update_status` in the business, when they ask, then it is refused (42501 in the database, 403 in the API)
- [ ] Given an owner who held the job and canceled it, when they ask for its canceled view, then the answer is not found
- [ ] Given a canceled view, when it is read or fails, then the reason is not logged

## Out of scope

- The tab bar under the view (the design shows it): `/job/[jobId]` is a stack screen above the
  tabs today, like the job screen. Same frame as the job screen
- Loading, offline and error frames for this view: none designed; it uses the job screen's
  states (`StateView`) and the old message
- A canceled job in the tech's history or Jobs list; telling techs with an open offer (B219)
- Changing the notification text or category; a canceled-by-owner push of its own
- The owner's or the web's view of a canceled job (B220, B227)
