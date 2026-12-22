# Shape: Custom fields and call link in the job drawer (B370)

The web job drawer hides the job's custom fields, and the customer's phone is plain text. Parent:
`../2026-12-22-0900-ux-review` (small fixes). The API part is done (B367): `getJobDetail` answers
`job.customFieldList`. No route, contract, database or permission change.

## The change

- **Job card**, between the Customer and Timeline cards, only when the list is not empty: title
  "Job" (as in New job, where these fields are filled), one row per field in the API's order, label at
  the start, value at the end
- **Values**: text and choices as saved, yes/no as "Yes" or "No", a number as its plain digits (a car
  year reads "2008", never "2,008")
- **Phone**: in the Customer card "John Reed · (347) 555-0190" reads the same, but the number is a
  link to `tel:+13475550190`. The name is not part of the link

Look: today's cards (`card`, `cardTitle`, `pairLine`). Nothing new is drawn: B374 redesigns the
drawer. A long value (200 characters) wraps inside the drawer.

## Code

- `packages/shared/src/phone.ts` (exported from `index.ts`): `callUrl(phone)`, moved down from
  the phone app's `tech-job/work.ts` with its test. `JobScreen` imports it from `@jovi/shared`
- `apps/web/src/features/jobs/detail.ts`: `customFieldText(value)`, words from the existing keys
  `newJob.yes` / `newJob.no` (as New job uses `jobs.detail.source.*`: no second copy)
- `components/JobDrawer.tsx`: `JobFieldsCard`, title `jobs.edit.job`; the phone is a plain `<a>`, not
  `AppLink` (the router's link is for pages)
- `contactLine` gives one string, so it can't hold a link: the card builds the line and `contactLine`
  goes. Its B157 test keeps its sentence and moves to the drawer's dom test
- `apps/web/AGENTS.md`, jobs part: name the Job card and the call link

## Decisions

- No `customer.view`, or an erased customer: the API answers `customer: null` and an empty list, so
  the drawer shows neither. The web adds no check of its own
- While the detail loads or after it failed there is no phone and no list (the row has neither)
