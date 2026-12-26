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

The file picked its midnights from the day it was loaded, so for one minute after UTC midnight the time a
receipt waits for (00:01) was still ahead of the database's real clock. Then a row claimed in the same
batch, due again 60 seconds later, falls in the same half hour, and the receipt gets the next place in
the row: 00:01:20, not 00:01:00. The product is right; the test's clock was not. #911 failed on this.

A test can't set the database's clock, so it sets its own: three days ago, where both midnights it waits
for are over at any time of day. The fair order tests need a midnight that is still ahead: they ask the
database for the first one at least 30 minutes ahead (at most 24.5 hours, and the database takes 25).

## Question for Edan

- Should the owner read why ("The invoice has too many different characters for a PDF")? A resend fails
  again until they make a new version with less text. Built: no, as it is so rare
