# Customer email field on create job and close (B133)

Backlog B133 (F1, F6). Needs B124 (API takes `customerEmail` on createJob and done closeJob) and
B131 (designs). Product answer: closed issue #310 (Edan, 2026-12-18). ADR 0020 point 5.

## What

- Phone New job, step 1 "Customer and job": optional "Customer email (optional)" field under Phone,
  hint "For the receipt and the review request." (design N.1). Sent as `customerEmail` when typed
- Phone Close the job (done): optional "Customer email (optional)" field under the payment method,
  hint "For the receipt and review request." (design N.3). Sent as `customerEmail` when typed
- Who sees the saved email (#310): the tech who **created** the job sees it, pre-filled on the
  close field. On a job someone else created (owner, manager) the field is write-only: it starts
  empty and the tech never reads the saved address

## Already there (no work)

- API: `createJob` and done `closeJob` take `customerEmail` (B124); web New job drawer has the
  field (`apps/web/src/features/new-job`). Web is done, no web work in this item

## Contract change (no new route)

`getJobWork` answer, `customer` becomes `workContactSchema` in
`packages/shared/src/contract/customers.ts`:

```ts
export const workContactSchema = jobContactSchema.extend({
  email: z
    .string()
    .nullable()
    .describe("The saved email only on a job the caller created; else null (write-only, #310)"),
});
```

`jobContactSchema` (offer accept, owner views) does not change. Run `pnpm contract`.

## Database

`jobs.work_view` is security definer: new migration `<ts>_work_view_email.sql`:

- `customers.email_by_id(business, customer)` (sql, stable, `search_path = ''`, execute revoked
  from public, anon, authenticated, service_role): the customer's email or null
- `create or replace jobs.work_view`: `customer` gets `email` = `customers.email_by_id(...)` when
  `mine.created_by = auth.uid()`, else `null`. Same grants as today
- `job-work.repo.ts` parses with `workContactSchema`

## Phone

- `new-job/form.ts`: draft gets `customerEmail` (default `""` so older drafts load); `toBody`
  sends it trimmed when not blank; a bad one shows problem `emailInvalid` at `customerEmail`
- `tech-job/close-form.ts`: `CloseForm.email` (default `""`), `emailFrom(work)` prefill;
  `closeBody` adds `customerEmail` when not blank; a bad one makes `closeBody` refuse (null) and the
  screen shows the problem
- i18n: `newJob.email.*`, `close.email.*` (label, placeholder `name@example.com`, hint, invalid)

## Out of scope

- N.1 Business row (B80) and Length chips (B143); N.3 info box "<business> sends the receipt by
  email" (needs the business name on the close screen: a later polish item)
- Web: already built. Owner views of the customer email: already in getCustomer (B124)
- Customer canceled close: no email field (B124 takes it only on done)
