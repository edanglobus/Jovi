# Shape: Customer details end for a tech at close (B433)

Parent: `agent-os/specs/2026-12-22-2200-tech-web-accounts` ("An owner's customers stay the owner's",
point 3). Edan, 2026-12-18, #206: "keep the customer contact hidden from the tech at close (the
stricter rule stays; drop the 24 h follow-up row)". Product spec 8.6 already says so.

**Rule**: a person sees a job's customer when they have `customer.view` in its business (owners: always),
or when it is their own job and it is accepted, on the way or arrived. Nothing else, no hours.
"Customer" means name, phone, email, address, notes, custom fields, and who a document is billed to.

## One SQL helper

`jobs.sees_customer(job jobs.jobs, see_customers uuid[]) returns boolean`, no grants. `see_customers` is
`platform.my_business_ids_with('customer.view')`, read once by the caller, so a list doesn't check
the permission per row. It reads the status, not `closed_at`: a closed job with no close time stays
hidden. Migration `20261223204000_contact_ends_at_close.sql`; no table changes.

## Every read

Checked on 2026-12-22 against `pre-develop` plus PR 729 (documents), all migrations applied.

| Read                                                                       | Today, after a tech's close                      | Change                                                      |
| -------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------- |
| `jobs.matching_jobs`: `searchJobs`, its search text, `jobs_table` (web)    | name, address and text match for 24 h            | `contact` comes from the helper                             |
| `jobs.settled_rows`: settlement Excel (`analytics.settlement_export`)      | customer name for 24 h                           | `settled_rows` answers null; the export drops its own check |
| `jobs.estimate_note_shown`: `estimate`, `job_estimate`                     | note for 24 h                                    | calls the helper                                            |
| the same through `jobs.invoice_job`: every invoice answer, 729's undo too  | `billTo` and `note` for 24 h                     | none in `documents`: it follows                             |
| the same through `documents.invoice_for_pdf`: PDF link, `may_read_invoice` | link and Storage file for 24 h                   | none in `documents`: it follows                             |
| `jobs.job_answer`: `closeJob` answer and its repeat (`closed_job`)         | **address, notes, custom fields, no end at all** | hidden by the helper, see below                             |
| `work_view`, `my_schedule`, RLS on `jobs.jobs`, `files.may_read`           | nothing                                          | none, tests stay                                            |
| `canceled_view`, `job_line`, settle-ups, notices, offers                   | no customer at all                               | none                                                        |
| jobs export, board, calendar, today, `job_detail`, customers               | needs an owner's action                          | none                                                        |

`closeJob` was not in the backlog row; it was found here. The rule goes into `job_answer` itself, so any
later answer that uses it is safe. A repeat with the same key already reads the job again.

## API contract

No route and no shape changes. `Job.address` stays a string: in a hidden answer `address` is `""`,
`notes` null, `customFields` `{}`. Null for the address would make installed apps refuse the answer of a
close that worked, and send it again. The descriptions of `closeJob`, `searchJobs`, `billTo` and
`getInvoicePdf` say "closed" in place of the hours. `TECH_CONTACT_HOURS` is deleted.

## Finishing the bill after the close

A tech still can, on their own closed job, with no time limit: create, edit, send, revise and resend
the invoice and mark it paid. The receipt email still goes out by itself at the close. The API fills
in the customer and the email address itself.

- **They see**: number, status, lines, tax, totals, payment, and their business's own details
- **They don't see**: `billTo`, `note`, `sentTo` (null) and the PDF (404). A note they send is saved and goes
  to the customer; the answer has it null. An edit without `note` keeps the saved one
- **No email saved**: send answers `no_customer_email` as today. The tech who closed the job may still
  save one for 24 h (`jobs.save_customer_email`). That is a write that answers only "saved", so this window
  stays; it is no longer the contact window
- A PDF link opened just before the close works until it runs out (60 seconds)

## The phone

`my-schedule/saved-reads.ts` keeps the schedule (addresses) and its jobs for offline use.

1. **The job leaves the copy**, both its schedule row and its saved job, when the API takes its close
   (sent now or later from the queue), takes a hand back, or answers its read with a gone code
   (`not_found`, `permission_denied`, `no_business`). Today a closed job read only drops the saved job, and a
   404 drops nothing. `my-schedule` gives a door for it; `tech-job` calls it. `isGoneCode` moves to
   `@jovi/shared` (the `my-schedule` door loads screens, which the plain tests can't), so the list
   is in one place
2. **A gone code on the schedule read** (`permission_denied`, `no_business`) removes the whole copy
3. **Order is by when a read started.** An answer whose read started before the job left, or before the
   newest saved answer, saves nothing over it. The order lives in memory: a restart ends every read
4. **One change at a time**: read, change and write of the copy run in one line, so two answers that
   come together don't undo each other
5. **The held page too**: after a taken close the job page drops what it holds (as hand back does), so a
   lost network right after can't show the customer again
6. **24 h stays only as the longest life of an offline copy**, counted from saving. New wording: "a
   phone with no network can't hear about a cancel, so a copy never lives longer than this"

Names the tests use: `SavedReads.leave(businessId, jobId)`; `jobLeft(businessId, jobId)` in the deps of
`sendCloseInOrder`, the senders of `createActionRounds` and `handBackFlow`; `dropHeldJob(client, queryKey)`
in `tech-job/moved-job.ts`.

## Small choices made here (reversible)

- **Close saved offline, not sent yet**: the job is still open for the API and the close may be refused, so
  the copy stays until the API takes it, 24 h at most
- **An owner who works their own job** keeps seeing the customer in the API (`customer.view`); their
  phone's saved copy still goes, as it is a copy for work
- **Estimate and invoice lines, cancel reason** are shown as they are: they are the work and the price, not a
  contact field. Someone can type a name there; we don't scan text
- **The settlement Excel** keeps its customer column, empty for a tech
- **Known, not closed here**: a tech can save their own email on the customer within 24 h and send the
  invoice to themselves. They had the same details while the job was open, and the owner sees `sentTo`.
  Since B496 they only fill an empty one: `2026-12-24-0620-customer-email-after-close`

No question for Edan: #206 decides the rule and nothing here touches money or access.

## Replaces

The 24 h lines in the specs `2026-12-14-2130-search-filters`, `2026-12-15-0157-customer-history`,
`2026-12-22-1400-estimates`, `2026-12-22-1802-invoice-api`, `2026-12-22-2107-invoice-pdf-email` and
`2026-12-15-0715-offline-moves`. Their tests move to "closed", in the same places.
