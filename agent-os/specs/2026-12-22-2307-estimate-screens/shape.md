# Shape: estimate screens (B334)

Build, edit and send a job's estimate, see where it stands, and mark it approved or declined by
hand. Design `design/v4/v0-release/web-estimate.png` (309:2705) and `phone-estimate.png` (296:664).
API: B332 (`2026-12-22-1400-estimates`), B385 (`2026-12-22-2100-estimate-by-hand`). No API change here.

## Two PRs

| Part | PR                      | Holds                                                                                                                                     |
| ---- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | This one (#734)         | Web, owner: the shared form rules, the Estimate card in the job drawer, the estimate page                                                 |
| 2    | Its own row, needs B334 | Phone, owner and tech: the same rules from `@jovi/shared`, a screen from the job. Its own spec; notes at the end. Part 1 works without it |

## Part 1: where things are

- **Card** in the job drawer (`features/jobs` shows it, `features/estimates` owns it): "Estimate",
  number, status, total, and one link: Create estimate, Edit estimate (a draft on an open job) or View estimate
- **Page** `/jobs/$jobId/estimate`, as drawn: breadcrumb "Jobs / #1042" ("Jobs" is a link), title
  and status, items table, totals, Send to, Options. The drawer only opens it: line items don't fit a 420 px drawer
- `apps/web/src/features/estimates/` (door: `EstimatePage`, `EstimateCard`), route
  `routes/job-estimate.tsx`. Jobs imports estimates, never the other way (no circle): the page
  calls `getJobDetail` and `getCustomer` (email, with `customer.view`) in its own `api.ts`
- The business is `viewAllBusiness`, as on `/jobs`. Query keys start with `["jobs"]` and hold the
  business and job, `gcTime` 0 (note and contact)
- UI from `@jovi/ui/web`; words through `t()`, the product's name only as `PRODUCT_NAME`

## Shared rules (`packages/shared/src/estimate-form.ts`, for both parts)

- `centsOfText` moves down from web `features/ui/money-text.ts` to `money.ts`; the web door re-exports it. It now takes
  commas only as thousands groups: "12,50" was read as $1,250. New job, job type prices and corrections get the same rule
- `basisPointsOfText("8.25")` is 825, by its digits, never float math; `taxPercentText(825)` is "8.25%"
- `estimateForm(estimate | null)`: the form as text. `checkEstimateForm(form)`: the request body, or
  problem codes by field (each app words them). `estimateFormChanged(form, estimate)`
- `estimateActions(estimate, { jobOpen, canDecide })`: which of edit, send, revise, decide show
  (display only; the API decides)
- Limits come from `estimateLimits`. No function here adds up money

## Rules

- **Totals are the API's.** Line totals, subtotal, tax and total are the last saved answer. After
  a change they read "—" with "Save to see the new total" until the save answers
- **Save first.** Mark as sent and the two by hand buttons save unsaved changes, then ask with the
  saved total. A failed save asks nothing
- **Nothing is made by looking.** Opening the page with no estimate shows an empty form; the first Save creates it
- **Keys.** One `Idempotency-Key` per action and body: Try again reuses it, a changed body gets a new one
- **Someone else changed it.** `editEstimate` and `sendEstimate` don't check what was seen, so the page reads
  the estimate again right before a save or send and stops if `updatedAt` moved. This narrows the race, it doesn't close it
  (API row proposed below). `decideEstimateByHand` checks `totalCents` in the API. B417 (#731)
  adds `updatedAt` there: the second of the two PRs to merge sends it
- **Version 2 draft over a version 1 that was approved** meanwhile: the page and card also read
  `previousVersionId` when the newest is a draft, and show the approved one, read only

## What "sent" does today

The API freezes the copy and starts its "valid for" days. **No email goes out and there is no
approve page until B333.** So the button is "Mark as sent", not the design's "Send by email", and
its check says the owner must give the customer the price themselves. B333 changes the words. The
API asks for a customer email even now, so with none the button is off and by hand still works.

| Status now           | Page                          | Actions                                             |
| -------------------- | ----------------------------- | --------------------------------------------------- |
| none, open job       | empty form                    | Save draft                                          |
| draft                | form                          | Save draft, Mark as sent, Mark approved or declined |
| sent, expired        | read only                     | Make a new version, Mark approved or declined       |
| declined             | read only                     | Make a new version                                  |
| approved             | read only                     | none (#633: no change after approval)               |
| job done or canceled | read only; none: no card link | none                                                |

On a done or canceled job a draft is read only too, and the card says View estimate.

## Decisions (autopilot, small and reversible)

- A page as drawn, not a drawer form; "Mark as sent" until B333; no Resend button (the API has
  none, a fix is a new version)
- Tax starts empty (0%), valid for at 30, one empty line. A line with every field empty is dropped on save
- A decision asks how (By phone, In person, By message), nothing picked at first. Approve says it can't be undone
- Unsaved changes ask before leaving. They are not kept in `sessionStorage`: the note may name a customer
- "Mark as sent" stays the button's name until B333 sends the email
- The API's refusal to send with no customer email stays; by hand works without one
- No saved tax rate for the business now: its own backlog row
- Save draft is off while nothing changed. A save or send whose answer got lost counts as done when the
  next read shows it landed, so Try again never blames someone else
- The by hand buttons sit in a "Customer's answer" card beside the items; Save draft and Mark as sent stay on top
- By hand buttons need `job.view_all` and `job.close`; only owners reach the web

## Part 2 notes (phone, own row and spec)

- `apps/mobile/src/features/estimates`, opened from owner job and tech job; `@jovi/ui`, not the web door
- A tech builds, edits and sends on their own job only, sees no by hand buttons and no customer
  email (the design's email line is for the owner), and the note may be null (B332)
- Offline: read what is loaded, change nothing; no queue for estimates

## Proposed rows

- Phone estimate screens (part 2), needs B334
- A saved tax rate for the business, filled in on a new estimate
- API: edit and send of an estimate refuse when it changed since the app read it (`updatedAt`), as B417 does for decide
