# Shape: invoice PDF, email, resend, download (B410, light F16)

## Scope

Slice 2 of `../2026-12-22-1802-invoice-api` ("Slice 2 design", tasks 7 to 12): a sent invoice becomes
a PDF in private Storage and an email to the customer with the PDF; a person can resend it and open
the PDF; a job with an emailed invoice gets no receipt email. No screens (B336).

**One PR.** Estimate: about 1,300 changed production lines without the generated `openapi.yaml`
(SQL 390, API 840, contract 70). If the build passes 1,500, cut here: this PR keeps the PDF, email,
receipt rule and cleanup (safe alone: no screen sends invoices yet), and the two routes with their
SQL go to a second PR.

## Flow

```
send_invoice (as today, one transaction)
  + issued_on, email_asked_at on the row
  + queue item documents.email_invoice {invoiceId, emailId, paid, logoId}
queue worker (one item at a time, 5 tries, then parked and reported)
  1 documents.invoice_to_email (no caller): the frozen row, or skipped
  2 build the PDF from it                      integrations/pdf
  3 save it to invoices/<business>/<invoice>.pdf  Storage writer (secret key), replaces
  4 email it, key invoice-<emailId>            messaging door sendInvoiceEmail
POST resend: the same item again with a new emailId
GET pdf: 60 s link signed with the caller's own token
```

## What differs from the slice 2 design, and why

- **Queue item, not an `InvoiceSent` listener.** The outbox runs listeners inside the sender's own
  request; ADR 0015 keeps the secret-key writer out of request-path code. The queue also builds one
  PDF at a time per instance (512 MB, 80 requests at once), gives a stop `signal`, and does not slow
  the send. `InvoiceSent` is still written, with no listener
- **Email key `invoice-<emailId>`**, not `invoice-<invoiceId>`: with one key per invoice the provider
  would drop every resend within its key window
- **No logo in the PDF**, only the business name. The secret-key logo reader is allowed for the
  `/logo/{token}` route only, and a logo is not frozen with the invoice. The email shows the logo as
  the receipt does
- **`issued_on` is new.** The date on the paper is the send day in the business's time zone. It must
  be frozen, or a changed time zone would change the bytes
- **The `pdfkit` bundle needs extra files.** Spike: bundled as today it stops at start, as it reads
  `data.trie` from disk. With that file next to `server.js` it works

## Failures and retries

| What happens                               | Result                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| PDF or Storage fails                       | Nothing is emailed; the queue tries again. What a customer has is always on file    |
| Email provider down                        | Tried again: same bytes to the same path, same key and body, so one email           |
| Email rejected, or our key is refused      | Logged and reported, not tried again. The PDF stays, so download works              |
| 5 tries used up (about 8 minutes)          | The item is parked and reported. A person can resend                                |
| Customer erased before the item runs       | Skipped: no PDF, no email                                                           |
| Customer erased while the item runs        | The email may go out; the nightly cleanup removes the file                          |
| Business closed before the item runs       | Skipped as not_found, as the receipt does: no PDF, no email                         |
| Replaced by version 2 before the item runs | Its PDF is saved (history), it is not emailed                                       |
| The sender leaves the business             | Still emailed: the right was checked at the send, so the item has no `requested_by` |
| Old API instance claims the item (deploy)  | It has no handler, so the item fails and is tried again                             |

Known limit: when all tries fail, no screen says so. "Email failed" on the invoice is a later item.

**Sent before this ships**: no queue item exists, so nothing is emailed late, and `email_asked_at` is
null, so the job still gets its receipt. A resend emails such an invoice.

## PDF

- Port `integrations/pdf`: `PdfWriter.write(document) -> { bytes, missing }`. The document is plain
  text parts already put in words by `documents`; the adapter only does layout. Fake keeps documents
- `pdfkit` 0.21.0 (MIT, 2026-11-20, checked on npm 2026-12-22), US Letter, layout of
  `design/v4/v0-release/web-invoice.png`: business, "INVOICE No. 1042", date, bill to, lines,
  subtotal, tax (only when not 0), total, note, "Questions? Call ..." (only with a phone)
- Bottom line: "Total due" and "Due on receipt"; or "Total" and "Paid Dec 22, 2026 · Cash" when it
  **went out** paid (`paid_at = sent_at`). Marking it paid later never changes the PDF
- **Same row, same bytes**: only frozen values, `CreationDate` and `ModDate` = `sent_at`. Spike: two
  builds 1.5 s apart were equal. A later `pdfkit` or font update may change bytes, not content; a
  resend then replaces the stored file
- **No customer email or phone in the PDF**: a tech may open it (B124)
- **Font**: Inter Regular and Bold, byte copies (343 KB each) of `@expo-google-fonts/inter` 0.4.3, the
  package the phone app uses, with its OFL licence. Covers Latin (also Polish, Vietnamese), Greek and
  Cyrillic. **Not** Hebrew, Arabic, Chinese, Japanese, Korean or emoji: each such character prints as
  `?`, and the count is logged (never the text). The email is not affected: mail apps have the letters
- **Image**: `tsup` copies the fonts and `data.trie` into `dist/`; the Dockerfile already copies
  `dist/`. `server.ts` reads the fonts at start, so a missing file fails the CI `/health` smoke test,
  not the first invoice
- **Limits**: 50 lines of 200 letters and a 1,000 letter note at most (contract). Spike: 50 lines took
  74 ms and 14 KB; about 115 MB for the whole process. The bucket and the adapter refuse over 1 MB

## Email

- `messaging` gets the door `sendInvoiceEmail`, kind `invoice` in `composeCustomerEmail`: business
  name, postal footer, unsubscribe link; like the receipt it also goes to an unsubscribed address
- Subject "Invoice 1042 from Bright Home Services". Text: total and "due on receipt", or "paid. Thank
  you."; "The PDF is attached". Marked paid after the send, the PDF still says "Total due", so the
  email says "The invoice as sent is attached. It is marked paid. Thank you."
- `paid` and `logoId` travel in the queue item, so a retry has the same body. The provider answers 409
  to another body under one key: the item would park and look failed though the first try was sent.
  Freezing the logo id was smaller and safer than reading that 409 as "sent", which could hide an
  email that never went out
- To the frozen `sent_to`, with the frozen name and address. A wrong address is fixed by a new version
- `EmailMessage.attachments`: file name (`invoice-1042.pdf`), bytes, type. Checked before any send:
  a plain file name, 1 MB in all. Resend gets them as base64

## Routes (contract: `packages/shared/src/contract/invoices.ts`)

Access `job.close`, own-job rule live in the definer function. Exported now, not yet in `invoiceRoutes`:
`test-writer` adds them and runs `pnpm contract`.

| id              | method, path                           | answer                 | route errors                                                       |
| --------------- | -------------------------------------- | ---------------------- | ------------------------------------------------------------------ |
| `resendInvoice` | POST `/v1/invoices/{invoiceId}/resend` | 200 `{invoice}`        | 404, 409 invoice_draft, 409 invoice_replaced, 429 rate_limited     |
| `getInvoicePdf` | GET `/v1/invoices/{invoiceId}/pdf`     | 200 `{url, expiresAt}` | 404, 409 invoice_draft, 409 pdf_not_ready, 503 storage_unavailable |

- `resendInvoice` is idempotent through `onceAsCaller` (B407): a repeat queues nothing and reads the
  invoice again as the caller
- `sendInvoice` and `resendInvoice` share the email limits (`application/email-limits.ts`): 5 an hour
  for one job, whoever asks, and 30 an hour for one person, else 429 `rate_limited`. By job, as each
  new version has a new invoice id. They are counted in the action's own transaction, after its
  checks: a repeat, a refusal and a rollback count nothing, and a 429 leaves the draft a draft
- Resend works on a canceled job and next to an unsent draft fix, as marking paid does
- `getInvoicePdf`: older (replaced) versions too. `pdf_not_ready` until Storage has the file. The link
  lives `INVOICE_PDF_LINK_SECONDS` (60) and is never logged

## Database (`supabase/migrations/20261223070000_invoice_pdf.sql`)

- Bucket `invoices`: private, 1 MB, `application/pdf`; the same limits in `storageBuckets`
- `documents.invoices` gains `issued_on date` and `email_asked_at timestamptz`, both not personal in
  `audit.columns`. `keep_invoice_frozen` lets only `email_asked_at` move after the send. An old row
  with no `issued_on` shows the day of `sent_at` in the business's time zone
- `documents.send_invoice` replaced: sets both and queues the item. New for `jovi_api` as the caller:
  `resend_invoice`, `invoice_pdf`. New with no caller (42501 when `auth.uid()` is set):
  `invoice_to_email`
- `documents.may_read_invoice(bucket, name)`, granted to `authenticated` for the Storage policy
  `invoices_read` (select only; no insert, update or delete policy). It and `invoice_pdf` share one
  rule: `job.close`, a tech only their own job and only until `TECH_CONTACT_HOURS` after its close, a
  sent version, customer not erased. It answers false, never an error, for a name that is not
  `<uuid>/<uuid>.pdf`
- `messaging.receipt_email` replaced: skipped, reason `invoiced`, through the door
  `documents.invoice_emailed(business, job)`: a `sent` or `paid` version with `email_asked_at`
- `files.stale_files` dropped and made again with `invoice_id`: PDFs in `invoices` whose invoice was
  erased (`sent_to` null after the send). It reads `storage.objects`, so a removed file is not
  answered again and one saved late is found the next night. The handler removes from `invoices`
  only the exact path `<business>/<invoice_id>.pdf`
- `documents.email_invoice` has no `platform.queue_kinds` row: only `send_invoice` and
  `resend_invoice` add the item, never a caller through `platform.enqueue`

## Erase, retention, backup

- Kept as long as the invoice row (no age limit). After a customer erase the link stops at once and
  the file goes the next night; `re_erase` after a restore works the same
- `backup-files` (B182) copies every bucket but `exports` and `imports`, so `invoices` too. A removed
  PDF leaves the backups 75 days after its mark, inside the 90 days promised

## Secret key (ADR 0015)

Edan, 2026-12-22, on #667: the server may save invoice PDFs in private storage with the Supabase
secret key. Only the bucket `invoices` was added, for the Storage writer and remover. The writer goes
only to queue handlers. Not covered: any other bucket, or reading with the key

## Decisions (autopilot, small and reversible)

- Storage before email: the download is what the customer got
- The receipt is skipped when the invoice email was **asked for**, not delivered: at the close the
  email may still be on its way, and two bills are worse than one late one
- An invoice sent after the receipt went out is still emailed (a person asked for it)
- Signing a link and answering its failure was copied in `files` and `analytics`; `documents` would be
  the third copy, so it moved to `platform/http/storage-link.ts` and `integrations/storage/signed.ts`
- `?` for a missing character, not a second font: Hebrew and Arabic also need right-to-left layout

- An invoice goes to an unsubscribed address, as the receipt does: it is about work the customer
  bought, not marketing (ADR 0020 point 4). `email_suppressions` holds unsubscribes only, no bounces
- The first send counts in the 5 per job: it lands in the same inbox

## References

- `../2026-12-22-1802-invoice-api`; queue file in Storage `../2026-12-20-1910-large-export-queue`;
  cleanup `../2026-12-18-2311-storage-nightly-cleanup`, `../2026-12-21-2227-logo-reader`
- Receipt `../2026-12-19-0135-receipt-email`; repeats `platform/idempotency.ts` (B407, #700)
- Issue #667 (Edan's answers); https://pdfkit.org
