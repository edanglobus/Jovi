# Acceptance: the business logo on the invoice PDF (B454)

Each line becomes one test with the same words. Tests are written before code.

## The PDF (`integrations/pdf/pdf.test.ts`, real small pictures made in the test)

- [ ] Given a PNG or a JPG logo, when the PDF is written, then the picture is above the business name inside 160 x 48 points with its shape kept, and the name, address and phone are still there
- [ ] Given a logo smaller than the box, when the PDF is written, then it is not made larger
- [ ] Given no logo, when the PDF is written, then its bytes are the same as before this change
- [ ] Given one document and logo, when the PDF is written twice, then the bytes are the same
- [ ] Given a WebP, a file that is no picture, a cut off one or one over 4 million pixels, when the PDF is written, then it has the business name only and says `logo_not_drawn`
- [ ] Given a small PNG that unpacks to far more than its size says, or with a second size header, when the PDF is written, then it is refused before it is unpacked in full, and the PDF has the business name only
- [ ] Given a JPG photo saved on its side, when the PDF is written, then it is turned and still fits the box
- [ ] Given a JPG with a part that pdfkit takes for the size header, when the PDF is written, then it has the business name only and says `logo_not_drawn`
- [ ] Given a PNG that unpacks to over 16 MB, when the PDF is written, then it is refused before it is unpacked; one of 2000 x 2000 with transparency is still drawn
- [ ] Given pdfkit fails on a picture that passed the check, when the PDF is written, then the answer has the error's class name with `logo_not_drawn`, never its message
- [ ] Given a PNG with a see-through color that pdfkit draws wrong, when the PDF is written, then it has the business name only and says `logo_not_drawn`
- [ ] Given a logo that makes the PDF larger than 1 MB, when the PDF is written, then it is built without the logo and says `logo_too_big`; a document over 1 MB without a logo still throws

## The queue handler (`documents/adapters/storage/invoice-files.test.ts`)

- [ ] Given a business with a logo, when an invoice is sent, then the saved and the emailed PDF have the logo, read once
- [ ] Given a logo, when the paid copy is made, then it has the logo too
- [ ] Given a business with no logo, when an invoice is sent, then nothing is read and nothing is logged about a logo
- [ ] Given the reader is off, or Storage refuses, is down or never answers, when the item runs, then after at most 5 seconds the PDF with the business name only is saved and emailed in that same try
- [ ] Given a logo was left out, when the item logs, then the line has ids and the reason and never a link, path, token or name
- [ ] Given the logo could not be drawn, when the item logs, then the line has the error's class name too
- [ ] Given the job is told to stop while the logo is read, when the item runs, then nothing is saved or emailed

## Which logo (`invoice-files.db.test.ts`, pgTAP `supabase/tests/invoice_logo.sql`)

- [ ] Given the logo is replaced between two tries, when the item runs again, then it reads the logo of the first try; a later resend has the new one
- [ ] Given the logo is removed between two tries, when the item runs again, then the PDF has the business name only
- [ ] Given a saved PDF, when the logo is replaced, then nothing is queued and the saved file stays as it is
- [ ] Given a ready or a replaced logo of the business, when files.logo_for_invoice runs, then it answers its path; a pending or removed one, one whose file was removed, an unknown id or a closed business answers null

## The reader (`integrations/storage/storage.test.ts`)

- [ ] Given the logo reader, when it reads bytes, then it sends the key only to sign, never to the link, and follows no redirect
- [ ] Given any bucket but logos, or a path that is not two uuids, when it reads bytes, then it is refused before a call
- [ ] Given Storage never answers, when the signal stops, then the read ends as unavailable: both calls get the signal
- [ ] Given Storage no longer has the file, when it reads bytes, then it is refused with status 404; any other refusal keeps its own
- [ ] Given a file over 2 MB, when it reads bytes, then it stops reading and throws; no error names the link or path

## Permissions

- [ ] Given an invoice of business A with the logo id of business B, when its PDF is made, then files.logo_for_invoice answers null and the PDF has the business name only
- [ ] Given a call with a person's claims, when files.logo_for_invoice runs, then it is refused with 42501; authenticated, anon and service_role may not run it
- [ ] Given a replaced logo, when its public logo link is opened, then it still answers 404

## Out of scope

- The logo on estimates, and on the web and phone invoice screens
- Making a large logo smaller; WebP or SVG logos
- Making PDFs already saved again
- A PDF preview of a draft
