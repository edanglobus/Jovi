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

## Small choices (Claude's, easy to change)

- Edit on the customer page shows only to those who may edit
- Canceled jobs show in the calendar in gray text with a red dot, and never block a time
- B502: `techPhone` shows on every open job a tech holds, as in the Jobs table, not only on late ones
- B502: the name follows the board: without `customer.view` it is null on the caller's own jobs too
- B502: `includeCanceled` is the text `true` or `false`; `jobs.calendar` takes it as a last argument
  with a default, so the API version still running keeps working

## Out of scope

Drag to move a job, month view, merging two customers, the tech's own schedule and offer page (B354),
the web Customers and Team pages (B348).
