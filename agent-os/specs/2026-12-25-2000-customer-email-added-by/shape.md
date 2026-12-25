# Shape: the owner sees who added a customer's email (B596)

From `../2026-12-24-0620-customer-email-after-close/` (B496, #888), "What stays open": a tech can still type their own address
where the customer has none. The owner now sees who typed it. No picture has this line: it goes under the email that the
customer panel (`design/v4/side-panel/web-customer.png`, plus B620) and the phone's customer page already show.

## Who added it

No new column. The database knows already:

| Email came from                                                | Known by                                                                                                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A close, a new job, a job a tech added, an edit                | the newest `audit.log` row of the customer with `email` in `changed_columns`: its `actor_user_id`                                                                        |
| An undone add, which put back the email another tech had typed | the `audit.log` row of that tech's `jobs.tech_adds` whose `filled` gained `email`, not older than the customer's row: its `added_by`. The customer's row names who undid |

So the add is asked first, then the customer's row. From the log, not from `filled` as it is now: the owner saving that same
email empties `filled`, and the card would name who undid. No actor (a queue or a restore): null. Old emails are covered too: the log is older than the email column.

**Shown only when that person can't create jobs in the business now** (`platform.person_can(.., 'job.create')`), the line B496
draws. An email the office typed needs no check, and a line on every customer would hide the ones that do.

- The owner replaces the email: the line goes. The owner saves other fields, or the same email: it stays
- A tech who was turned off or removed: their name stays (`identity.member_name`, as on their jobs)
- An erased person or a deleted account: no name, the apps say `personName(null)`, "Removed person"
- An erased customer: `not_found`, as today

## Contract

`customerCardSchema` gains one field, so `getCustomer` (`GET /v1/customers/{customerId}`, `customer.view`) and `editCustomer`
(`PATCH`, `customer.edit` and `customer.view`) answer it. Methods, paths, access, inputs and errors do not change:

    emailAddedBy: z.object({ name: z.string().nullable().describe("null when they were erased") }).nullable().optional()
      .describe("Who typed the email, when they can't create jobs here (a tech); null when the office did or there is no email. Missing from an older API")

Optional only for an app newer than the API; the API always sends it. Not in `customerSchema`: lookup, create job and close job
don't answer it. No id, no time. A tech holds no `customer.view`, so nothing new reaches a tech.

## Database

One migration, functions only: `20261226140000_customer_email_added_by.sql` (#934 and #922 take the two before it).

- `jobs.email_filled_by(business, customer, since timestamptz) returns uuid`: who added the add above, put back at or after `since`
- `customers.email_added_by(saved customers.customers) returns jsonb`: `{name}` or null. Reads `audit.log` by `business_id` and
  `row_id` (index `log_business_row`) and `table_name`, newest `occurred_at` first
- `customers.by_id`: as in `20261223223000`, plus `email_added_by`. `customers.edit` answers through it

Both new ones are granted to no one (revoke from `jovi_api` too). `customers.answer` stays: jobs reads it.

## Screens

- **Web**, customer panel, Details: under the email, in the quiet text color, "Added by Dani Reyes"
- **Phone**, customer page: the label of the email row reads "Email, added by Dani Reyes". One line in `customerFacts`, one
  text, no component: under 0.2 KB

## Defaults (autopilot, small and reversible)

- No "at the close" and no date: a tech can also type it on a job they add, and the name is what the owner acts on
- A tech who may create jobs later is trusted with emails, so their line goes
- Known: two saves of one customer's email in the same instant can be logged in the other order (`occurred_at` is when the
  transaction began), so the line may name the first. The next change puts it right

## Out of scope

- The line on the job panel, the estimate and the invoice side, a notice to the owner, a "this is right" button
- Any change to who may save an email (B496)

## Touches

`packages/shared/src/contract/customers.ts`, `apps/api/openapi.yaml`, `apps/api/src/modules/customers`,
`apps/web/src/features/customers`, `apps/web/src/i18n/en.ts`, `apps/mobile/src/features/customers` (`customers.ts` only),
`apps/mobile/src/i18n/en.ts`, `supabase/migrations`, `supabase/tests`, `supabase/AGENTS.md`. Tables: none changed; reads
`customers.customers`, `audit.log`, `jobs.tech_adds`, `jobs.jobs`.

- **#910** changes `searchCustomers` in the same contract file and the phone's customers screens and job rows: other lines
- **#923** reads `audit.log` and `jobs.tech_adds` for a job's note, with its own function: nothing shared to wait for
- **#929** is identity only; both change `openapi.yaml`: merge, then `pnpm contract`
