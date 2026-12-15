# Acceptance: Fix request notices (B197)

Sources: `reference/product-spec.md` 8.6 ("Edit amount after close": owner yes, tech "no (asks
for a fix)"), F17 (owner and tech categories the user picks, quiet hours only urgent, in-app
notification center), `reference/v0-acceptance.md` F17 ("Turning a category off stops it at
once"; "Every notification sent also shows in the notification center; tapping it opens the job")
and Security ("A user of business A never gets a row of business B"); backlog B197 (from B69 Out
of scope). Database lines become pgTAP in `supabase/tests/fix_request_notices.sql`; API lines
vitest in `apps/api/src/modules/ledger` (`fix-requests` use case and route db test); shared in
`packages/shared/src/contract/messaging.test.ts`; phone in
`apps/mobile/src/features/notifications`.

## Database

- [ ] Given a tech's done job, when the tech asks for a fix, then each person with `job.change_amount_after_close` in the business gets one `fix_requested` notification for that job, and the tech gets none
- [ ] Given a tech who also holds `job.change_amount_after_close`, when they ask for a fix, then they get no `fix_requested` for their own ask and the owner gets one
- [ ] Given an open ask, when the tech asks again for the same job (`fix_already_asked`), then no second `fix_requested` is written
- [ ] Given a job not done, or another tech's job, when a tech asks, then no `fix_requested` is written
- [ ] Given an open ask, when the owner corrects the job to a new amount, then the tech gets one `fix_answered` notification for that job, and the owner gets none
- [ ] Given an open ask, when the owner corrects the job to the same amount (no entry written), then no `fix_answered` is written
- [ ] Given a done job with no open ask, when the owner corrects its amount, then no `fix_answered` is written
- [ ] Given an answered ask, when the owner corrects the job again, then no second `fix_answered` is written
- [ ] Given an owner who turned `fix_requested` off in that business, when a tech asks, then the ask is saved and the owner gets no notification; turned on again, the next ask notifies
- [ ] Given a tech who turned `fix_answered` off, when the owner corrects the job, then the ask is answered and the tech gets no notification
- [ ] Given a tech who is no longer an active member of the business, when the owner corrects a job they asked about, then the ask is answered and the tech gets no `fix_answered`
- [ ] Given a `fix_requested` or `fix_answered` that should push, when it is saved, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction
- [ ] Given a recipient inside quiet hours and a non-urgent job, when the notice is saved, then the center row is written and no outbox row
- [ ] Given `messaging.notify_fix_requested` and `messaging.notify_fix_answered`, when their grants are checked, then no role can run them
- [ ] Given `messaging.is_category`, when it reads `fix_requested` and `fix_answered`, then both are categories

## API

- [ ] Given a tech who asks for a fix, when `createFixRequest` answers 201, then the owner got one push with the job id and category `fix_requested`, and the answer is the same as before
- [ ] Given the push adapter fails, when a tech asks for a fix, then the route still answers 201 and the failure is logged
- [ ] Given an ask answered `asked`, when the use case runs, then it asks the outbox to deliver once; `fix_already_asked`, `not_found`, `illegal_status_change` and a repeated `Idempotency-Key` do not
- [ ] Given the notification settings, when an owner reads them, then `fix_requested` is listed for the owner, on by default, and can be turned off; a tech's list has `fix_answered`, on by default, and can be turned off

## Shared

- [ ] Given product spec F17, when the categories are read, then `fix_requested` is an owner category and `fix_answered` a tech category, and only `job_offer` is locked

## Phone

- [ ] Given a `fix_requested` row, when it shows, then its title starts with "Fix requested"; a `fix_answered` row starts with "Fix answered"
- [ ] Given a `fix_answered` notification with a job, when the tech taps it, then it is marked read and opens `/question-line/[jobId]` with the job and business
- [ ] Given a `fix_requested` notification, when the owner taps it, then it is marked read and opens Today

## Permissions

- [ ] Given owners of business A and B, when a tech of A asks for a fix, then only A's `job.change_amount_after_close` holders get `fix_requested` and B's owner reads none in their center
- [ ] Given two techs of a business, when the owner corrects a job one of them asked about, then only that tech gets `fix_answered`; the other tech reads none in their center

## Out of scope

- Immediate push for `fix_answered`: `correctJobAmount` lives in the jobs module (PR #338 open
  there); the outbox timer sends it within about 10 s. Follow-up: call `deliverDue` after a
  correction
- Owner phone screen for asks (no approved design); tap opens Today like every owner category
- Web notification panel (`design/web/new-communication-and-system-web`, no web bell yet)
- A notice for the owner's "Reply" without a correction: Reply has no data or route yet
  (needs-edan #282 item 2)
- Holding the asked line out of "Close week" and an ask deadline (B69 Out of scope, #267)
- Push text and the real push adapter (B73, blocked on Expo credentials)
