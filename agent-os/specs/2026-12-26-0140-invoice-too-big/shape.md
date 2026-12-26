# Shape: an invoice PDF over 1 MB fails at once (B704), a test safe at midnight (B705)

## B704

Some 5,000 different Chinese signs in one invoice make a PDF over 1 MB (`PDF_MAX_BYTES`), and the writer
throws. The queue then tries 5 times, though the same invoice always gives the same file. The owner hears
only after the fifth, and the error log says the same as for a PDF that broke in another way.

- The writer throws `PdfTooBig`, with `reason: "pdf_too_big"`. `documents` reads it by its shape, as it
  does the email port's reasons: application code may not import an integration
- `email-invoice.ts` settles it as a refused email is (B451): `settle_invoice_email` with failed true, one
  error log and one report with `reason: "pdf_too_big"`, the item is done. The database already ignores
  an email that is not the newest, and a replaced or erased invoice
- It holds for both files: the one that is saved, and the paid copy that is only emailed (B452). When the
  paid copy is too big the saved file stays
- Every other PDF, Storage or database error is tried again as today

"Its own words" are the reason in the log and the report. The owner sees what they see for every failed
invoice email: B451 decided that why it failed is for ops. No contract, database or screen change.

## B705

`email-cap.db.test.ts` picks its midnights from the day it was loaded. The fair order tests need the next
one to stay ahead of the database's real clock, which a test can't set. Now the file picks the first
midnight at least 30 minutes ahead, so none passes while it runs. It is at most 24.5 hours ahead, and the
database takes 25.

## Question for Edan

- Should the owner read why ("The invoice has too many different characters for a PDF")? A resend fails
  again until they make a new version with less text. Built: no, as it is so rare
