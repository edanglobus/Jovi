# Shape: every job notice opens its job on the web (B694)

Source: v0-acceptance F17, "tapping it opens the job". B438 (#923) did it for `job_added` only and made all the
parts: the row's link, `/jobs?job=<id>`, and the banner for a job that doesn't open.

## The rule (`rowHref` in `notifications.ts`)

A row is a link to `jobHref(jobId)` when all of these are true, whatever its kind:

1. It has a `jobId`
2. It has a `jobTitle`. The API sends it only for a job that is there and that the person may see now
   (`jobs.title_seen_by_caller`), so a gone or refused job is a plain row, not a link to an error
3. Jobs shows its business (`viewAllBusiness`)
4. A `job_added` row also has its `addedJob`, as today

No list of kinds: a new kind, also one this app doesn't know, opens its job by the same rule. `week_closed`,
`evening_summary`, `new_device_login` and `export_ready` have no `jobId`, so they stay as they are.

A press does what `job_added` does: Jobs opens with the job's panel, the bell's panel closes, the notice is marked read.

## When the job changed since the notice

- **Another tech, done or canceled**: the panel shows the job as it is now, for any status
- **Gone or refused after the list was read**: "This job didn't open" with Try again over the jobs list (B438)

## Techs on the web

A person with no `job.view_all` in any business sees "use the phone app" and no bell. An owner who also takes
jobs gets tech kinds too (`job_offer`, `job_changed`): they open the same panel. When the business isn't the one
Jobs shows, the row is plain.

## Default (autopilot)

Autopilot default (Edan can change): every kind opens the job's panel at its top, never a section such as Invoice.

## Out of scope

- **Phone: "This customer already has an open job"** on the added job notice. Its words are in
  `apps/mobile/src/features/notifications`, which open PR #912 holds. Needs a new row after #912
- Opening a job of another business than the one Jobs shows; marking a plain row read; new words or looks

## Touches

`apps/web/src/features/notifications`, `apps/web/src/features/shell` (tests only), `apps/web/AGENTS.md`. No API, contract,
table or new words. First load: 345,617 of 350,000 bytes; one condition changes, at most 100 bytes more.
