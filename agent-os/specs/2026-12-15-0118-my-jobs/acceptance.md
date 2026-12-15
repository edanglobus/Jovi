# Acceptance: Tech's own jobs on the phone (B88)

Source: `reference/v0-acceptance.md` F2 ("Direct assign gives the job to the tech with no accept
step"), F3 (statuses accepted, on the way, arrived), F15 ("Active jobs and today"), F17 (a job
opens from where it shows), "Security and permissions"; `reference/product-spec.md` F11 ("Tech:
My schedule list for today and week") and 8.6 (a tech sees only their own jobs). Builds on B138's
My schedule (`agent-os/specs/2026-12-15-0025-my-schedule`) and its approved designs
`design/mobile/today/` and `design/mobile/states-today/`. No component test runner: app lines
test the feature logic the screen calls (`features/my-schedule/*.test.ts`).

## Open a job from My schedule

- [ ] Given a job on My schedule, when I tap its row, then the job screen opens for that job and its business (`/job/[jobId]`)
- [ ] Given a job the owner gave me by direct assign for today, when I open My schedule, then it shows and its row opens the job, with no offer notification needed

## Still open from before today

- [ ] Given a job I took that started before my business's today and is still accepted, on the way or arrived, when My schedule shows, then it shows under its own date, above today
- [ ] Given such a job, when it shows, then it has its time in the business zone, business name, job type, address and status pill, and no reminder line
- [ ] Given a job of mine that is done, canceled or deleted, or a job that starts today or later, when the earlier jobs are read, then it is not added a second time and closed jobs never show
- [ ] Given a picked business chip, when earlier jobs show, then only that business's earlier jobs show, and a business with only earlier jobs does not show "No jobs scheduled"
- [ ] Given the earlier jobs read fails or I am offline, when My schedule shows, then the week's agenda still shows as before (B138 states) and the earlier jobs come back on the next read
- [ ] Given My schedule is on screen and the app in front, when 15 s pass, then the earlier jobs are read again with the agenda

## Permissions (8.6, ADR 0010)

- [ ] Given I see every job in my business (owner who also works jobs), when earlier jobs are read, then the request asks only for jobs whose tech is me, and a row with another tech is dropped
- [ ] Given a job of a business not in My schedule's business list (I left it, was disabled, or lost `job.update_status`), when earlier jobs are read, then it does not show

## Out of scope

- Jobs scheduled after the 7 days My schedule shows (product spec says "today and week"; a longer list needs a product decision, see report)
- A new API route or any change in `modules/jobs`: earlier jobs come from the existing `POST /v1/jobs/search`
- Saving the list for offline use across app restarts (F15 cache, own row), a "Choose another day" picker (B138 follow-up), the Home hero ("Technician on a job / between jobs" design, own row), the Jobs tab search list (B24 / B153)
- More than 100 still-open earlier jobs (one search page)
