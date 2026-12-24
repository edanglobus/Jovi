# Clean after deploy

Backlog: B447, B529, B538. Things kept only so an older API version could run next to a newer
database. Nobody sees a change.

## Is it safe now

A deploy migrates first, then starts the new API, and keeps the old one when that fails
(`standards/database/migrations.md`). So the version on dev must work without each thing. That is
`origin/develop` at 0fd99d0a (PR 852, Deploy run green on 2026-12-23). Read there with
`git grep` and `git show`:

| Thing                                                          | What develop does                                                                                                              | Verdict |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------- |
| `jobs.stored_job_number(uuid, uuid)`, a function, not a column | No API code and no SQL function calls it, only its own pgTAP tests                                                              | Drop    |
| `identity.email_send_counts` with 4 arguments                  | `email-codes.repo.ts` calls the 5-argument one (with `purpose`); no SQL function calls either                                   | Drop    |
| `identity.email_add_code` with 6 arguments                     | `email-codes.repo.ts` calls the 7-argument one (with the person); no SQL function calls either                                  | Drop    |
| Setting `documents.paid_mark`                                  | Sets it `on` in every invoice send and resend, the only two that queue the email, and reads `paidMark`                          | Drop    |
| Setting `jobs.emails_estimates`                                | Sets it `on` in every estimate send and decision (by hand and by link), and knows the two notices and `no_business_address`     | Drop    |
| Email text `later`                                             | Only for a queue item with `paid` and no `paidMark`, which only a version before B452 made                                      | Drop    |

- **Develop still sets both settings.** That is fine: a setting is not an object in the database.
  Setting one that nothing reads does nothing. Only the reads in SQL go, and they were always `on`
- The version before it on dev (187d9863) also has B407, B411, B452 and B333, so going back one
  deploy works too. An older one than that does not
- `main` is from 2026-12-14, before all of these. Its database gets them made and dropped in one go
- `scripts/`, `infra/` and the workflows (backup, restore) name none of them

## What changes

**One migration**, `supabase/migrations/20261224090000_clean_after_deploy.sql` (a later number if
`pre-develop` moved past it). No table, column or row changes. Three plain `drop function`, with the
full argument types, no `cascade`. Three `create or replace` from their newest body, only the
condition gone, so grants and arguments stay:

- `documents.queue_invoice_email` (from `20261223225000`): a paid invoice always gets `paidMark`
- `jobs.save_estimate_decision` (from `20261224000000`): a decision always writes its notices
- `jobs.send_estimate` (from `20261224080000`, not the older copy in `20261224000000`): a business with
  no postal address always gets `no_business_address`

**API**

- `invoices.repo.ts` and `estimates.repo.ts` stop setting the two settings (`sayEmailsEstimates` goes).
  `emails` in `callOnce` stays: it also counts the email limits
- `InvoiceEmail.paid` in messaging becomes a boolean; `later` and `paidStatus` in `email-invoice.ts` go.
  It is still `paid` of the queue item, not worked out from the mark: the two differ for an invoice that
  went out paid and was undone
- `paidMark` stays optional in the queue item: an unpaid invoice has none. Only its comment changes

**One `Refused` class**: `Refused` in `apps/api/src/platform/idempotency.ts` is the shared one since
B407. Three repos still have their own copy with `outcome` in place of `code`: `hand-back.repo.ts`
(dispatch), `job-types.repo.ts` (jobs), `fix-requests.repo.ts` (ledger). They import the shared one. All
three already use `onceOnly` from that file, so it stays there. No answer changes. PR 871 changes
none of these files (looked at 2026-12-24; look again before the build)

**Docs**: `supabase/AGENTS.md` loses `jobs.stored_job_number`, "only when the API set
`documents.paid_mark`" and the last sentence on `jobs.emails_estimates`.

## Choices (Autopilot default)

- An invoice email queued before B452 (before 2026-12-23 12:54 UTC on dev) for an invoice that was
  marked paid after the send can now only go out when ops runs a parked item again by hand. It then
  says "$97.43 paid. Thank you." with the PDF as it was sent. A resend from the app gives the right PDF
- The tests of the old behavior go with it (list in `tasks.md`). That is not weakening a test: what
  they check is what the backlog rows remove

## Risks

- Undo is a new migration that makes the functions again; no data is lost
- Locks: `create or replace` and `drop function` take no table lock
