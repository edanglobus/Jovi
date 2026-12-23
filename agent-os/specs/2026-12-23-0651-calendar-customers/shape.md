# Shape: calendar, phone Jobs and Customers, one word per status

Edan on 2026-12-22: "overall looking good, make a deep research on the app and designs and make
refinements". He approved the seven drawings on 2026-12-23. Pictures: `design/v4/calendar-customers/`,
Figma page 08, section 404:6589.

## One word per status (B481)

| Word         | Status           | Replaces                       | Dot               |
| ------------ | ---------------- | ------------------------------ | ----------------- |
| Needs a tech | `new`, `offered` | Unassigned, Offered, New, Open | orange            |
| Accepted     | `accepted`       | Scheduled, Open                | gray              |
| On the way   | `on_the_way`     | In progress                    | blue ring, hollow |
| Arrived      | `arrived`        | In progress, Working           | blue, full        |
| Done         | `done`           | Closed                         | green             |
| Canceled     | `canceled`       | no change                      | red               |

- The same words in both apps, exports and emails to the business. The API's status values do not change
- "In progress" stays only as the name of the filter for On the way and Arrived together
- "Late", "Unpaid" and "Offered to 2 techs" are notes beside the word, never a status
- The button that finishes a job is still "Close the job"

## Web calendar (B504)

- **Day**: Needs a tech first, then a column per tech. Late blocks have Call, blocks with no tech
  have Assign. A job of an hour or less puts its status on the first line. The now line runs behind blocks
- **Week**: a row per tech (Needs a tech on top), days across, Monday first. It replaces the hour grid
- "Free until" and "busy until" come from Today's API (`getBoard.techs`), so only today shows them;
  other days show the number of jobs
- A click opens the job in the side panel. A click on an empty slot still starts a New job there

## Phone (B505, B506, B507)

- **Jobs** reads `searchJobsTable`: Needs you, the rest of today, the days ahead, earlier days.
  Chips: All, Needs you with its count, In progress, Unpaid, Canceled. The filter sheet and saved
  filters stay, behind a Filters chip at the end of the row
- **Unpaid** chip, "not paid" rows and Mark paid come only with B373's API. Until then they are left out
- **Calendar** opens from the button on Jobs and leaves the switch on Today: week strip with counts,
  filter by tech, the day as a list with the now line. It replaces the hour grid
- **Customers** opens from Me and leaves the Jobs tab. Search, then who was served lately
- **Customer**: Call, Text, Map, New job with the customer filled in, money and jobs, then every job
- An owner of more than one business picks the business as on today's screens

## API

- **B502** `getCalendar` jobs add `customerName` (null without `customer.view`), `lateSince` and
  `techPhone` (same rules as the board), and `includeCanceled` in the query. Without it canceled
  jobs stay out, so installed apps keep working. `getCustomer` adds `spentCents`, `lastJob`
  and `createdAt` ("Customer since March")
- **B503** `editCustomer`, new: name, phone, email and address. There is no such route today. Own
  action in the permission matrix, owner only at the start. The audit log says which fields changed,
  never the values. A phone another customer of the business has is refused, never merged

### `editCustomer` contract (B503)

- `PATCH /v1/customers/{customerId}`, tag customers, access `customer.edit` (new key, owner only). The
  route and the database also ask `customer.view`: the answer is the whole customer, and the 409 tells
  that a phone is known. The existing owner roles get the key in the migration
- Body: `businessId`, and at least one of `name` (up to 80), `phone` (typed any way, saved as E.164),
  `email` (`customerEmailSchema`), `lastAddress` (up to 300, the card's word). Only sent fields change
- `null` clears name, email and address; a blank name or address clears too, as a job's notes. The
  phone is never empty: `null` or blank is 400, because it is the customer's key
- Answer: 200 `{ customer }`, the same `customerCardSchema` as `getCustomer`
- Errors: 400 `validation_failed`; 404 `not_found` (not in the business, no such customer, erased or
  deleted); 409 `customer_phone_taken`. The 409 never says who has the phone
- Database door: `customers.edit(business uuid, customer uuid, changes jsonb)`, for `jovi_api` only.
  `changes` has only the sent keys `name`, `phone`, `email`, `last_address`. Answers `{outcome: edited}`
  plus the fields of `customers.by_id`, or `{outcome: phone_taken}` or `{outcome: not_found}`

## Small choices (Claude's, easy to change)

- Edit on the customer page shows only to those who may edit
- Canceled jobs show in the calendar in gray text with a red dot, and never block a time
- B502: `techPhone` shows on every open job a tech holds, as in the Jobs table, not only on late ones
- B502: the name follows the board: without `customer.view` it is null on the caller's own jobs too
- B502: `includeCanceled` is the text `true` or `false`; `jobs.calendar` takes it as a last argument
  with a default, so the API version still running keeps working
- B503: no `updatedAt` check. Only estimates have one (B417, B486); jobs, invoices and business details
  have none and no standard asks for it. Two edits of different fields both stay
- B503: an edit that changes nothing writes nothing, so no audit row. Own phone typed again is fine
- B503: only the business's live customers hold a phone. One of an erased or deleted customer, or of
  another business, is free
- B503: `lastAddress` is the address the next job starts with. Saved jobs keep their own address, and a
  new job for the customer still sets the name and last address, as today
- B503: a tech on an open job sees the new phone, as they must call it. On a job they added they still
  see the name and email they typed (B435)
- B503: what the owner saved stays when a tech undoes the add that made the customer or filled the
  field, also when the value is the same (as an email saved again, `jobs.keep_saved_email`)
- B503: a value the owner changed or cleared never comes back from an older add when another add is undone.
  An add made after the owner's save, or an email a tech types at the close after it, may fill an empty field
- B503: name and address refuse control characters (400), as an estimate line does
- B503: a sent invoice keeps its name, address and email, so a resend goes to the email it was sent to.
  Revising the invoice is enough to send it to the new one (decided)
- B503: a receipt link keeps reading the customer's name live, so a spelling fix shows. Its address and
  money stay (decided)

## Out of scope

Drag to move a job, month view, merging two customers, the tech's own schedule and offer page (B354),
the web Customers and Team pages (B348).
