# Shape: phone customers in the new look (B507)

Part 7 of `../2026-12-23-0651-calendar-customers/` (approved by Edan 2026-12-23). Pictures:
`design/v4/calendar-customers/phone-customers.png` (Figma 405:7504), `phone-customer.png` (405:7636),
`design/v4/empty-states/phone-customers.png` (424:6702).

**No API, contract or table change** (the two longest lengths of an edit only get a name). Reads `searchCustomers`, `getCustomer`, `searchJobs`, `getBusinessTimeZone`;
saves with `editCustomer` (B503). The API decides, counts and sums.

## The way in

Me gets a Customers row, for someone with `customer.view` in any business (`showCustomersButton`, as today).
The button on Jobs goes (B506's calendar button stays). PR 881 also edits Me: add only this row.

## The list (`TabPage`, back to Me)

1. "Customers", under it "214 people and businesses" (the API's `total`; "1 customer" for one)
2. Search: "Name, phone or address". Waits 250 ms after the last key, asks with `q` from 2 characters
3. One card, "Newest first", each row its own item of the list, so a long one stays fast. The next page loads at the end of the list; a customer shows once

| Row   | Says                                                                                      |
| ----- | ----------------------------------------------------------------------------------------- |
| Title | the name; no name: the phone                                                              |
| Line  | "Lockout, today", "Rekey, yesterday", "Rekey, Dec 14"; another year "Rekey, Dec 14, 2025" |
| End   | "4 jobs" (`pastJobCount`) and the arrow                                                   |

No last job: no line. Days are in the time zone of the row's own business; until it is read the line is only the
job type, never a wrong day.

**Several businesses**: the list stays one list over every business where the person sees customers (no `businessId`
is sent), as today. A row opens, edits and makes a job in its own business.

## The customer (`TabPage`, back to Customers, Edit at the end)

1. Name ("No name"), "Customer since March"; another year "Customer since March 2025"
2. **Call**, **Text** (nothing typed), **Map** (only with an address): the phone's own app. It can't open: a line says so
3. **New job for Sarah**, only with `job.create` in this business; name, phone and last address filled in, as today
4. A card: Spent (`spentCents`), Jobs (`pastJobCount`), Last job ("Today", "Yesterday", "Dec 14"; none: "None yet"),
   then Phone, Email and Address, each only when there is one
5. **Jobs**, "Newest first": every job, 25 at a time, the rest as the page is scrolled

| Job row | Says                                                                                     |
| ------- | ---------------------------------------------------------------------------------------- |
| Title   | "Lockout · #1042"                                                                        |
| Line    | "Today, Dani, Done"; no tech: "Dec 14, Needs a tech"; an erased tech is "Removed person" |
| End     | "$185" when done, nothing for an open or canceled one                                    |

Rows don't open anything, as today. The time zone falls back as today (`cardTimeZone`).

## Edit (a sheet, `customers/edit/[customerId]`)

Shows only with `customer.edit` in this business. Name, Phone, Email, Address, Save, and Cancel across from the title.

- Only the fields that changed are sent. Nothing changed: Save closes and sends nothing
- An emptied name, email or address is cleared (`null`). The phone can't be empty
- The shared contract checks the fields before anything is sent; the problem shows beside its field
- `customer_phone_taken`: "Another customer has this phone" beside Phone, never who. What was typed stays
- Any other failure: a line over Save, what was typed stays, Save sends again (the same edit twice is safe).
  With no clear answer the edit may be saved, so what it sent goes again also when the old value is put back
- Saved after the sheet closed or after sign out: the customer is not put back into memory
- Saved: the sheet closes, the page has the answer at once, and every read that shows a name is read again
- The route has only ids. Names, phones and emails are never in a route, storage or a log

## States

| State                   | List                                                                  | Customer                                       |
| ----------------------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| Loading, offline, error | today's words, Try again                                              | the same                                       |
| Failed reload           | the last answer stays, with a line that says so                       | the same                                       |
| Refused (`isGoneCode`)  | "You can't see customers here." and nothing that was read             | the same, for either read                      |
| Nothing yet             | "None yet", no search, the card: first row with New job, outline rows | Jobs card says "No jobs yet"                   |
| No match                | "No customers match", the search stays                                |                                                |
| Jobs fail on their own  |                                                                       | the customer shows; Try again on the Jobs card |

- A refusal is the query's **answer**, not its error (as `readJobsPage`): TanStack Query keeps old data under an
  error, so names would come back when the next read gets no answer. A refused page takes the pages before it off
- Read again when the screen or the app comes back to the front. Answers leave memory with the screen (`gcTime` 0)
- New job in the empty card only for someone who may create one (`useNewJobAction`); without it, no button

## Where it lives

- `features/customers`: `customers.ts` (words, rules), `customers-read.ts` (new, plain: reads, refusals, pages),
  `customer-edit.ts` (new, plain: fields, what to send, problems), thin screens, `CustomersLink` (the Me row)
- `features/search`: its door also gives `SearchBox` and `createSearchBox`; the customers' own search box goes
- `directionsUrl` moves from `tech-job/work.ts` to `@jovi/shared` (`maps.ts`): a second feature needs it
- `features/shell` `TabScreen`: the `action` prop loses its last user and goes
- `@jovi/ui`: no change (PR 873 is open there). The label over a value is one small part inside the feature
- The replaced parts, styles and words of `en.ts` are deleted; the bundle stays under `bundle-limit.json`

## Decisions (autopilot default, easy to change)

- **"Newest first", not "Lately"**: `searchCustomers` orders by when a customer was first saved, and the phone can't sort
  pages it has not read. "Lately" with last served first needs the API: B580
- **No "Quote $130"** on an open job: `searchJobs` does not answer the quote, and `searchJobsTable` needs
  `job.view_all`, which someone who sees customers may not have: B580
- **No "Paid"** on job rows: not part of this item (B373, B564 gave the API the unpaid invoice)
- Phone and spent leave the list row, as in the picture; both are on the customer page
- Email shows on the page, or a saved email could not be seen after Edit
- The job number stays (it moves to the title, as on Jobs for a job without a name)
- The status word keeps its capital letter: one word everywhere (B481)
- Spent and Jobs come from `getCustomer`, as the list, not from the job search's totals
- Edit has no picture: it is built from `SheetPage` and `Input`, like the invite sheet
- "4 jobs" is the `amount` of `ListRow`, so it is a little darker than in the picture
- Edit sits on the title's row, as a page's button does on Team, not on the row of the back link
- No tab bar on these pages, as on Team, which also opens from Me
- The Me row uses `GroupCard` and `ListRow`; the rest of Me moves with B354

## Follow-up: backlog row B580

- API: `searchJobs` answers an open job's quote, then the job rows here and on a tech's Jobs tab show "Quote $130"
- API: `searchCustomers` can order by last served (cursor on it), then the phone's card reads "Lately". Until then the
  parent's "who was served lately first" is not met
- API: `searchJobs` answers a job's notes, then the customer's history shows them

## Out of scope

The notes of past jobs in the history (`searchJobs` does not answer them), "Quote $130" and "Lately": all in row B580.
Unpaid and Paid (B373, B564), erase a customer (B520), opening a job from the customer page, a business name or picker
on the list (B41), merging customers, the rest of Me (B354, B476).

## Touches

`apps/mobile/src/features/{customers,search,shell,tech-job}`, `apps/mobile/src/app/customers`,
`apps/mobile/src/app/(tabs)/{me,jobs}.tsx`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/i18n/en.ts` (own keys),
`apps/mobile/AGENTS.md`, `packages/shared/src/{maps.ts,index.ts,contract/customers.ts}`. No DB tables.
