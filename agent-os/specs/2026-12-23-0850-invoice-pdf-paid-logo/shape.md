# Shape: an invoice sent again says it is paid (B452, light F16)

## Scope

A gap B410 left (`../2026-12-22-2107-invoice-pdf-email`): an invoice marked paid after it was sent and
then resent goes out with a PDF that says it is paid, when and how. Today that PDF says "Total due" and
only the email says it is paid.

API only. No new route, no screen (B336), no change in `messaging`, `identity` or `files`. The logo in
the PDF (B454) is a later part, at the end: nothing about the logo changes here.

## How it works today

`resend_invoice` queues `documents.email_invoice {invoiceId, emailId, paid, logoId}`. The handler
builds the PDF from the frozen row, saves it at `<business>/<invoice>.pdf` (replacing it) and emails
the same bytes with key `invoice-<emailId>`. "Paid" is printed only when it went out paid
(`documents.went_out_paid_with`). One key must always carry the same body and file: with another
body the provider refuses the retry and a sent invoice looks failed.

## The paid copy (B452)

- **Two papers.** The _saved_ PDF stays the invoice as it was sent, always. The _emailed_ PDF is the
  paid copy when the invoice was paid at the moment of the resend. The paid copy is never saved
- Why not save it over the old one: after "undo paid" (B421) the download would say "Paid" for an
  unpaid invoice until someone resends, and a late retry could bring it back
- **Frozen in the queue item.** For a paid invoice `queue_invoice_email` adds
  `paidMark: {on: "yyyy-mm-dd", with: method}` from the row. A retry reads the item, not the row, so an
  undo or another method between two tries changes nothing. Unpaid items keep exactly today's keys
- `on`: `issued_on` when it went out paid (`paid_at = sent_at`), else the day of `paid_at` in the
  business's time zone. An invoice sent before `issued_on` existed has none and gets that day too, as
  `invoice_to_email` does
- The copy says "Total" and "Paid Dec 24, 2026 · Cash". Everything else, also the date at the top and
  `madeAt`, is as in the saved one. Same facts as the saved one (it went out paid): one file, built once
- The email then says "$97.43 paid. Thank you." and "The PDF is attached." (`paid: "when_sent"`, a text
  that exists). `later` ("The invoice as sent is attached. It is marked paid.") stays only for items
  queued before this ships, which have no `paidMark`. Removing it from `messaging` is a later chore

| Case                                       | Saved PDF        | Emailed PDF                    |
| ------------------------------------------ | ---------------- | ------------------------------ |
| Sent, marked paid, resent                  | due              | paid, date and method          |
| Then undone and resent                     | due              | due                            |
| Went out paid, resent                      | paid             | the same file                  |
| Went out paid, undone, resend asked        | paid             | refused, 409 `sent_as_paid`    |
| Then marked paid again by check and resent | paid, 1st method | paid, the new date and "Check" |

- The last row changes B421's "the PDF shows the first method" for the emailed copy only: a customer
  must not get a wrong method. The 409 rule, `went_out_paid_with` and `invoice_to_email` do not change
- An undo while an email waits: it goes out as it was asked for, as B421 decided
- **Who sees it**: the copy goes only to the frozen `sent_to`. Technicians open only the saved PDF, so
  they see nothing new

## Database (`supabase/migrations/20261223225000_invoice_paid_copy.sql`)

- `documents.queue_invoice_email` replaced (copy it from `20261223221000`): adds `paidMark` when paid
  and the API says it reads it
- No table, column, trigger or right changes
- `packages/shared`: only the words of `resendInvoice` ("with the same PDF" is no longer true)

## Decisions (autopilot, small and reversible)

- The paid copy is not saved; "Download PDF" shows the invoice as it was sent
- Deploy: an API version before this one refuses an item with `paidMark`, after 5 tries for good, and it
  keeps running when a deploy fails after the migrations. So the new API says it reads the key
  (`documents.paid_mark` = `on` in the transaction of a send or resend) and only then is it added. Left:
  while both versions run, the old one may pick up a new item; the queue tries it again. The setting
  can go in a later release
- Went out paid also carries `paidMark`, so there is one rule

## References

- `../2026-12-23-0002-undo-invoice-paid`, `../2026-12-23-0321-invoice-email-failed`;
  design `design/v4/v0-release/web-invoice.png`

## Later: the logo (B454, waits for #795)

Not part of B452. The invoice PDF shows the business logo (Edan's yes, issue #714, ADR 0015).

**Question for Edan (issue #795)**: ADR 0015 says "the business's own **current** logo". Here that is
the logo that was current when the email was asked for, minutes earlier. Same business, bucket, key and
reader. Suggested: yes

- **Which logo**: the `logoId` already in the queue item, which was the current one when the email was
  asked for (the email body shows the same one). B410 has an accepted line that a logo changed between
  two tries does not change the email, now also its file. A replaced logo's file stays a day
  (B318), tries end after about 8 minutes
- New `files.logo_for_invoice(business, logo)`, for `jovi_api` with no caller (42501 with one): the path
  of a logo of that business that was finished and whose file is not removed, else null. A pending
  upload is never answered. `files.logo_target`, the public link's rule, does not change
- `LogoReader` stays the only thing with the key and only the files module holds it. It gains
  `read({bucket, path, signal}) -> bytes`: signs its short link as today, then a plain GET of that link
  with no key, 5 s limit, no redirect, 2 MB cap. Same checks on bucket and path. Fake and off too
- The files module's door gains `readInvoiceLogo(businessId, logoId, signal)`; `app.ts` gives it to
  `documentsQueueHandlers` and nothing else. `documents` gets bytes, never a link or a reader
- **Layout**: the design draws no logo on the paper. It goes top left above the business name, in a box
  of 160 x 48 pt, shape kept. The name, address and phone always stay

### Never a failed invoice (logo)

| What happens                                                                            | Result                                                                           |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| No logo, reader off, file gone, Storage refuses                                         | Business name only, as today                                                     |
| Storage down or slow                                                                    | Tries 1 and 2 throw, so the queue tries again; from try 3 (about 90 s) name only |
| Not a PNG or JPG, cut off, over 4 million pixels, or unpacks to more than its size says | Name only                                                                        |
| The PDF with the logo is over 1 MB (a logo may be 2 MB)                                 | Built again without it                                                           |

- Why throw at first: a try that already sent with the logo must not be followed by one without it. The
  three last rows give the same answer each time, so every try has the same file
- **Known limit**: if a try was sent but its answer was lost, and the logo can't be read any more, the
  retry has another file under the same key. The customer still gets one email; at worst the invoice
  is marked "email failed" (B451)
- **The picture is checked before pdfkit unpacks it.** Spike (pdfkit 0.21.0): a 292 KB PNG that says it
  is 200 x 200 took the process to 688 MB, over our 512 MB, which would stop every business. So the
  adapter reads the size from the header and unpacks with a hard limit first. Also from the spike: a
  picture gives the same bytes in two builds, and a bad file throws
- Left out logos are logged with ids and a reason word, never a link, path or name
- Database: `files.logo_for_invoice` gets its own migration. Reference: `../2026-12-21-2227-logo-reader`
