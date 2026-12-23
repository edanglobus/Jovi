# Shape: cap invoice emails per customer address (B455)

Follows `../2026-12-22-2107-invoice-pdf-email` (B410). Found in the review of #705.

## Problem

`application/email-limits.ts` caps sends and resends together: 5 an hour per job and 30 an hour per
person. One customer with six jobs can still get 30 invoice emails an hour from one person, and more
when several people send.

## Design

One more check in the same `rateLimits.take`, so nothing new is built:

| Limit                       | Key                                   | An hour |
| --------------------------- | ------------------------------------- | ------- |
| `invoice_email_per_job`     | job id                                | 5       |
| `invoice_email_per_address` | business id + hash of the address     | **10**  |
| `invoice_email_per_user`    | user id                               | 30      |

- **10**: twice the job cap, so two jobs can be fixed and resent in one hour, and a third of what one
  inbox can get today. `EMAILS_PER_ADDRESS`, a constant next to the other two, not an env variable:
  changing it is one line
- **All or nothing, as today**: counted in the action's own transaction, after its checks. A repeat of
  an Idempotency-Key, a refusal or a full limit counts nothing on any of the three. Full: 429
  `rate_limited` with `Retry-After`; a draft stays a draft and nothing is queued
- **Per business**: with one count for all businesses, a stranger's business could use up the cap and
  stop another business's bills. The same address in two businesses has two counts
- **By address, not customer id**: two customers can share an inbox, and that inbox is what we protect

## Where the address comes from

The send's answer can't be used: `sentTo` is null for a tech, so a tech would skip the cap. New
function, called after the send or resend in the same transaction:

`documents.invoice_inbox(business uuid, invoice_id uuid) returns text`

- `stable`, `security definer`, `search_path = ''`, granted to `jovi_api` only, as the caller
- Same rights as `documents.invoice`: `find_invoice`, then `jobs.invoice_job(..., false)`. Another
  tech's job, another business, a draft or an erased customer: null. No `job.close`: 42501
- Answers `messaging.email_hash(sent_to)` in hex (sha256, trimmed, lower case; already in B125), so
  the address never leaves the database. That hash can be guessed back, so it is personal data:
  never logged, never in an answer or error
- The limiter then stores only the HMAC of it with `LIMITS_HMAC_SECRET` (B178)
- Null after a send: the repo throws, so the send is undone. An email is never sent uncounted

`send_invoice` and `resend_invoice` do not change. No table, no index, no new secret. During a deploy
the old API runs on without the new cap.

## Contract

No new route, field or code. Only the `rate_limited` text in `packages/shared/src/contract/invoices.ts`
adds "to this address", then `pnpm contract`.

## Receipt and estimate emails: not included

- **Receipt** (`messaging/application/receipt.ts`): another path. It is sent by the `JobDone` listener,
  not by a request, so there is no one to answer 429 to. One per close, none for an invoiced job
- **Estimate**: no email is sent today (B332 only writes `EstimateSent`). When one is built it should
  get its own address cap
