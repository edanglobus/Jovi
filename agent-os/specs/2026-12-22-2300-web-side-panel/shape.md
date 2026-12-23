# Shape: web side panel

Asked by Edan on 2026-12-22: the web drawer is too thin and misses details. Design approved by
Edan the same day. Pictures: `design/v4/side-panel/`, Figma 386:5890. Look: Ledger v4.4
(`../2026-12-22-0100-ui-shift-v4/shape.md`).

## Rules for every panel

- **One component**: `Drawer` in `@jovi/ui/web` (B343), 560 px wide, full height. The old
  `apps/web/src/features/ui/Drawer.tsx` goes away when its last user moves (B470)
- **Order**: who it is, what needs the owner now, details, money, history. A section with nothing
  in it is hidden
- **Head**: status dot and number, name, one line of facts, then Call, Text and Map as links
  (`tel:`, `sms:`, maps). A button shows only when its value exists
- **Footer** stays in view. The next step is the last button on the right, one Primary per panel.
  Save buttons show only after a change
- **Looking** (job, customer, tech): not modal, no dimmed page, the list beside it stays usable and
  another row changes the panel. **Typing** (New job, Edit job, Close the job, filters): modal,
  the page is dimmed, a click outside does not lose what was typed
- **One panel at a time**: a job opened from a customer or a tech replaces the content, with a
  Back link at the top. Nothing stacks
- **Sizes**: from 1200 px beside the list; under 1200 px over the page, dimmed; under 600 px it
  fills the screen and the footer keeps the next step, the rest is under More
- **Motion**: slides in about 0.35 s, off under reduced motion
- The app only shows what the API sends. Free or busy, jobs that day, the split and balances come
  from the API. A value it does not send is left out, never worked out in the app

## The job's next step

| Status                      | Primary              | Also                                |
| --------------------------- | -------------------- | ----------------------------------- |
| Needs a tech                | Send to N free techs | Assign on each tech, Edit, Cancel   |
| Offered                     | Resend               | Who was asked, Assign, Edit, Cancel |
| Accepted, on the way, there | Close the job (B321) | Edit, Cancel                        |
| Done                        | none                 | Correct the amount                  |
| Canceled                    | none                 | none                                |

Close the job shows on arrived only for now: the API refuses a close from accepted and on the way.
Edan said yes to both for someone with `job.view_all` on 2026-12-23 (issue 770); B508 builds it
(`../2026-12-23-0016-web-close-job/shape.md`).

Buttons still follow the permissions the drawer checks today. Until B321 lands, Close the job is
not shown.

## Kept from today's drawer, not all drawn

Urgent mark, "No tech has accepted yet" banner, why a tech gave the job back, tech share change,
cancel reason dialog, overlap question, amount correction with reason, photo full size, "No access
to customer details", Removed person, erase a turned off tech, Show more jobs.

## Small choices (Claude's, easy to change)

- New job has Name beside Phone, because a new customer needs a name. The rest follows the phone
- "New job for Sarah" opens New job with the customer filled in
- Busy techs can be picked too, with the overlap question (as on the phone)

## Out of scope

New API fields, techs on the web (B425), the phone app.
