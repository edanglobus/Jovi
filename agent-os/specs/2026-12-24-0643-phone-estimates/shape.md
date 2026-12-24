# Shape: estimates on the phone (B485, B597, B539, B556)

Rows: B597, B485, B539, B556

The owner and the tech build, edit, send and follow a job's estimate on the phone, by the web's rules.
Design `design/v4/v0-release/phone-estimate.png` (296:664). Part 2 of `../2026-12-22-2307-estimate-screens`; since then came
sending by email (#816, #829), failed email and Resend (#855) and the saved tax rate (#879).

## Contract: one new route (B597)

| Route                                                            | Access      | Answer                                   | Errors                                                                            |
| ---------------------------------------------------------------- | ----------- | ---------------------------------------- | --------------------------------------------------------------------------------- |
| `getBusinessTaxRate`, GET `/v1/businesses/{businessId}/tax-rate` | `job.close` | `{ taxBasisPoints: 0 to 10000 or null }` | 403 `permission_denied`; 404 `not_found` (not in the business, or it was removed) |

- In `packages/shared/src/contract/identity.ts`, exported, **not yet in `identityRoutes`**: `test-writer` adds it with `pnpm contract`
- Database: `identity.business_tax_rate(business uuid) returns jsonb`, `{outcome: found | not_found, tax_basis_points}`. Checks
  live: an active member (else `not_found`), `job.close` (else 42501). Only `jovi_api` runs it. No table change. One file,
  `20261224192000_tech_reads_tax_rate.sql`
- API: beside `getBusinessTimeZone` in `modules/identity`. Nothing in `modules/jobs` changes
- Someone in no business gets 403 `no_business`, at the API's gate, as on every route
- Why this right: `job.close` is who may create an estimate, and the rate already shows on every estimate they read. The rest
  of the business's details stay behind `business.manage`

All estimate routes exist already and are used as they are.

## Shared (`packages/shared`), moved down from `apps/web/src/features/estimates` and `features/ui`

| File                 | Holds                                                                                                                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `estimate-rules.ts`  | `HeldEstimate`, `countingEstimate`, `emailMark`, `markedEstimate`, `withVersion`, `hasMoved`, `holdsBody`, `estimateNumberText`, and `estimateRefusal(code)`: a refusal's short name ("frozen"), or null. Words stay in each app |
| `estimate-writes.ts` | `estimateCalls(api, businessId)`: the reads and writes of web `api.ts`. `saveDraftOver` and `sendSeenDraft`: read again first, know a lost answer, never write over someone else (now inside `use-estimate-editor.ts`)           |
| `action-keys.ts`     | `actionKeys(newKey)`: one Idempotency-Key per action and body. The web's `useActionKeys` becomes a thin hook over it                                                                                                             |

- The web imports them and drops its copies. **Its tests stay as they are and pass**: that is the proof of the move
- Not moved: `use-typed-form.ts`, `use-one-action.ts` and the editor hook, as `packages/shared` has no React
- Not touched: files of the open web PRs #894 to #897, so `features/ui/index.ts` and `apps/web/src/i18n/en.ts` stay

## Phone: `apps/mobile/src/features/estimates`

- `estimate-flow.ts`: what is typed, the open item, the checks and every action, one at a time. Plain `.ts` with
  `view()` and `subscribe()`, like `help.ts`, so tests run in node. `estimate-view.ts`: words and rows. `estimate-read.ts`: queries
- `screens/EstimateScreen.tsx`, `components/`: `EstimateCard` and the page's parts. `routes.ts`: `estimateRoute(businessId, jobId)`,
  route `app/estimate/[jobId].tsx`, one line in the root `_layout.tsx`
- The door requires the screen lazily (as `owner-job/index.ts`), so a feature tested in node can import it. It imports neither
  `tech-job` nor `owner-job`

### Entry: `EstimateCard({ businessId, jobId, status })`

A `GroupCard` "Estimate" with one row that opens the page. Mounted with **one line** in `tech-job/screens/JobScreen.tsx` (after
`JobDetails`) and one in `owner-job/screens/OwnerJobScreen.tsx` (after the rows).

| Estimate                 | Row                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| none, open job           | "Create estimate"                                                                                       |
| any                      | "E-1007", its status, the API's total. Under it "The email didn't go out" or "Customer's email changed" |
| none, closed job         | no card                                                                                                 |
| no `job.close`, or a 403 | no card, and with no `job.close` nothing is asked                                                       |
| can't be read (offline)  | "Couldn't load the estimate", pressing it reads again. The rest of the job page works                   |

`getJobEstimate` answers 404 both for no estimate and for a job that isn't theirs, so a 404 on an open job shows Create
estimate; the job page itself already shows such a job as gone.

### Page, as drawn

Top to bottom in `DetailPage` (Back, "Estimate"):

1. Head: "Estimate E-1007" or "New estimate", the status badge, "Version 2" once there are two, customer and email, job type and
   address. **The email only for who has `customer.view`**: a tech never sees a saved one (B124)
2. Items. A row: text, "2 × $45.00", total. Pressing a row of a draft opens its three fields in place, with Remove and Done; one is
   open at a time. Add item adds one and opens it. A new estimate starts with one open
3. Subtotal, Tax 8.25%, Total
4. Options of a draft: Valid for (days), Tax, Note to customer. Else Details: sent, valid until, decided and how, the note
5. Customer's answer (owner only): Mark approved, Mark declined. Pressing one opens its check in the card's place
6. Bottom bar: Save draft and Send by email, or Make a new version

Send by email asks in the shared `Dialog`. The "..." of the design has nothing left to hold, so it is left out.

## Rules (the web's; the full words are in the B334, B333, B532 and B487 specs)

- **Totals are the API's.** After a change the amounts that could differ read "—" with "Save to see the new total"
- **Save first.** Send and both answers save what is typed, then ask with the saved total. A failed save asks nothing
- **Nothing is made by looking.** The first Save creates it
- **Keys.** Try again with the same body reuses its key; another body gets a new one
- **Someone else changed it.** Read again before a save or send, and `updatedAt` goes with each. Typed text stays, and Show the
  saved one loads theirs
- **The rate** starts a new estimate. The form waits for it, a refusal counts as none, and the filled in rate is not typed text
- `estimateActions` says which actions show, with `canDecide` = `job.view_all`. The API decides
- A 403 or 404 is an answer (`null`: the page needs no code), never the query's error, so names and notes go at once. `gcTime` 0. Nothing of
  an estimate is saved on the phone

## What differs from the web

- **Who**: the page is for `job.close`. With `job.view_all` the job comes from `getJobDetail`, else from `getJobWork` (the tech's own
  active job)
- **No email**: with `customer.view` the reason shows before sending and Send is off. A tech can't know: the API's 422
  `no_customer_email` says "This customer has no email. Ask the owner to add one."
- **Offline**: the phone knows only from a call that failed. Reads show the app's offline state with Try again. A write says "No
  internet. Nothing was saved" with Try again and keeps the text. There is no queue for estimates: a price must not go out hours later
- **Leaving** with unsaved text asks: `usePreventRemove` (Back, swipe, Android's back). Signing out is never held up
- **Resend** is there for who sees the mark: the API hides it from a tech who added the job (B532)
- **A resend is about the version before the draft**: sent or refused, what is typed on the draft stays, and so does the saved
  one it started from. Only a save moves that, or the next save would write over someone else's

## Tech job page (B556)

`phoneZone` in `tech-job/when.ts` becomes a function, read at each render by `JobHead`, `JobDetails` and `use-today-offers.ts`.
`jobDetailRows` loses its unused `_now`.

## Help (B539)

`helpQuestions` gives "estimate" to the phone too, for who has `job.close`. The words are the web's: open the job, Create
estimate, add the items, save, Send by email; the customer approves or declines from a link and we tell you.

## Size

The hard cap is 5.6 MB, and about 77 KB were left. The budget was 35 KB, from "one character of source is about 0.7 byte".
**It grew by 53 KB** (iOS 5,574,416, Android 5,577,958, against 5,521,752 and 5,525,390; `expo export --clear --source-maps`, both on
one machine), so about 22 KB are left. A first version took 63 KB. Of the 53, 33 are code, 5 words, the rest tables per function
and string: small functions, `async` and object spreads cost far more than their characters. What is left to cut are rules and
states, and this spec keeps those. **The autopilot run accepted the 53 KB**: it is under the hard cap.

`DetailPage` gets the keyboard props `SheetPage` has (a field stays over the keyboard, a tap on a button counts at once). No
change for pages without fields.

## Decided by autopilot (small, easy to change)

- Items open in place, not in a sheet: the row and the totals stay in view, and a sheet over a page would need its own leave check
- A tech sees no answer buttons: `decideEstimateByHand` is for `job.view_all`
- Its own small route for the rate, not a wider `getBusinessDetails`
- The web still reads the rate from `getBusinessDetails`: owners have it there
- After an approval by hand, Owner job, the tech's job page and the Jobs tab read again, as their price changed
- Send by email also shows on a new estimate, as drawn: it saves first, like on a draft
- Both answers read the estimate again before their check, so the total shown is the saved one
- What went wrong or was done shows in the bottom bar, beside the button that was pressed
- Try again after an offline open also reads the business's time zone again: `businessTimeZoneQuery`, from the shell's door
- The card on the job page asks once per opening; Today and the Jobs list show nothing about estimates

## Touches

- `packages/shared/src`: contract `identity.ts`, the three files above, `help.ts`, `index.ts`; `apps/api/openapi.yaml`
- `apps/api/src/modules/identity` (new route files, `index.ts`, ports; PR #900 is in the same module, in other files)
- `supabase/migrations`, `supabase/tests`: a new function, no table change
- `apps/web/src/features/estimates`, `apps/web/src/features/ui/use-action-keys.ts`: imports only
- `apps/mobile/src/features/estimates` (new), `owner-job`, `help`, `src/app`, `src/i18n/en.ts`
- `apps/mobile/src/features/tech-job` (PR #899 is there): one line in `JobScreen.tsx`; B556 in `when.ts`, `job-details.ts`,
  `JobHead.tsx`, `JobDetails.tsx`, `use-today-offers.ts`
- `packages/ui/src/components`: `DetailPage.tsx` (keyboard props), `HeadCard.tsx` (`end`), `MoneyLines.tsx` (`quiet`), `Input.tsx` (a longer name for a screen reader)
- `apps/mobile/src/features/shell` (`businessTimeZoneQuery`), `apps/mobile/test/screen.fake.ts`
