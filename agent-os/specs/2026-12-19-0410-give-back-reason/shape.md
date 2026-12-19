# Shape: Owner sees why a tech gave a job back (B198)

## Scope

B115 stores each hand-back (`dispatch.hand_backs`: tech, reason, old status, time) and tells the
office, but no owner screen shows the reason. This item shows it on the phone's Owner job screen
(B187, `apps/mobile/src/features/owner-job`), opened from the Jobs tab, as the approved design
draws it.

Approved design (`design/mobile/new-settle-ups-job-share-and-give-backs`, 2026-12-18):

- **Owner job / Given back / Default** (`208:8468`, `owner-job-given-back-default.png`): a warm
  banner above the rows, return arrow icon, "{tech} gave this job back", then
  "{time} · “{reason}”", the reason word for word. The Status row reads "Unassigned again"

No web design shows the reason (`design/web/*` has none), so web is out of scope. The board has no
drawn reason either; the owner reaches the job from the Jobs tab.

## Read (no new route)

`getJobDetail` (`GET /v1/jobs/{jobId}`, `job.view_all`) gains one field:

- `givenBack`: `{ techName: string | null, reason: string, at: datetime } | null`
  (`jobGivenBackSchema`, written in `packages/shared/src/contract/jobs.ts` and exported)
- The job's latest hand-back, only while the job waits for a tech again: status `new` or
  `offered`, and no status change since the hand-back moved it anywhere else (no event since then
  with `to_status` outside `new`, `offered`). Otherwise null. So a job taken again, then given
  back again, shows the newest reason; a job sent and undone still shows it; a job accepted,
  closed or canceled since shows none
- `techName`: the tech's member name now (`identity.member_name`), null when they are no longer a
  member. `at` is UTC, the hand-back's `created_at`
- `test-writer` puts `givenBack: jobGivenBackSchema.nullable()` into `jobDetailSchema` with the
  red tests (adding it now would break every `JobDetail` fixture before the tests exist), as B187
  did for `quotedPriceCents`

**Who may see the reason**: whoever may read the job detail, `job.view_all` (owner, dispatcher),
the same people the `dispatch.hand_backs` RLS policy already lets read it. No extra key: the reason
is about the job, not the customer, so `customer.view` does not gate it. A tech never reads job
detail (403), another business gets 404.

## Database (one new migration)

- `dispatch.last_hand_back(business uuid, job uuid) returns jsonb` (stable, invoker, granted to no
  one; door for jobs, like `dispatch.open_offers_of`): the newest `dispatch.hand_backs` row of
  the job (`order by created_at desc, id desc limit 1`) as `{tech_id, reason, at}`, or null
- `jobs.job_detail` replaced (same as `20261219163000`, plus `given_back`): when `saved.status`
  is `new` or `offered`, take `dispatch.last_hand_back`, and keep it only if no
  `jobs.job_events` row of the job has `occurred_at > at` and `to_status not in ('new',
'offered')`; then add `tech_name` from `identity.member_name`. Same grants (jovi_api only).
  The hand-back's own event is at transaction time, before `created_at` (clock time), so it never
  hides itself
- `dispatch.last_hand_back` is not security definer, so the definer list in
  `business_isolation.sql` is unchanged

## App (`apps/mobile/src/features/owner-job`)

- `owner-job.ts`: `ownerJobView` gains `givenBack: { title, line } | null`. Title
  `ownerJob.givenBack` "{name} gave this job back" (`ownerJob.givenBackNoName` "A tech gave this
  job back" when the name is null). Line `ownerJob.givenBackLine` "{when} · “{reason}”": `when` is
  the time alone on the business's today ("10:12 AM"), else `Mon D time`, in the business time
  zone (`whenOf` rules). The Status row reads `ownerJob.status.givenBack` "Unassigned again" when
  `givenBack` is set
- `OwnerJobScreen`: a banner between the head and the rows (warning tone tokens, `@jovi/ui`
  icon), reason wraps in full. Text through `t()`. No new hook: `useOwnerJob` already reads
  `getJobDetail`

## Decisions (autopilot, small and reversible)

- Only the latest hand-back shows; older ones stay in the table (history is a later item)
- "Unassigned again" also for `offered`? No: the Status row follows the status; only `new` with a
  hand-back reads "Unassigned again", `offered` keeps "Sent to techs"
- No-name words "A tech gave this job back" (design has no case for it); in `en.ts`

## Out of scope

- Web (no web design for the reason), the board card, the job timeline
- "Send to techs" and "Assign one tech" buttons on Owner job (drawn, but they are dispatch actions,
  another item)
- Hand-back history (every reason of a job), push text with the reason

## Touches

`packages/shared/src/contract/jobs.ts`, `apps/api/src/modules/jobs` (detail repo),
`supabase/migrations` (new), `supabase/tests/job_detail.sql`,
`apps/mobile/src/features/owner-job`, `apps/mobile/src/i18n`. Tables: none changed (reads
`dispatch.hand_backs`, `jobs.job_events`). Functions: `jobs.job_detail` (replaced),
`dispatch.last_hand_back` (new)
