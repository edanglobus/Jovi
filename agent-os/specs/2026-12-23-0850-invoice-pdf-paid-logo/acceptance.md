# Acceptance: an invoice sent again says it is paid (B452, light F16)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec F16 (a PDF invoice in the business's name) and 8.6; roadmap V0 (invoice with PDF,
paid marked by hand); backlog B452; the B410 and B421 specs. The logo (B454) is at the end, for later.

## Paid copy

- [x] Given an invoice sent unpaid on Dec 22 and marked paid with cash on Dec 24, when it is resent, then the emailed PDF says "Total" and "Paid Dec 24, 2026 · Cash", not "Total due" or "Due on receipt", and its number, date, lines and sums are as before
- [x] Given that resend, when the email is read, then it says "$97.43 paid. Thank you." and "The PDF is attached.", and not "as sent"
- [x] Given that resend, when the queue has run, then the saved PDF is still the one that says "Total due", with the same document as at the send
- [x] Given an invoice sent before PDFs were made, when it is marked paid and resent, then the PDF as it was sent is saved and the paid copy is emailed
- [x] Given an invoice marked paid at 02:00 UTC by a business in Chicago, when it is resent, then the paid copy has the Chicago day
- [x] Given an invoice that went out paid with cash, when it is resent, then the emailed file is the saved one, built once, also after the business changed its time zone
- [x] Given an invoice that went out paid with cash, was undone and marked paid again with check, when it is resent, then the emailed PDF says the new day and "Check", and the saved one still says "Cash"
- [x] Given a paid invoice that was replaced before its item ran, when it runs, then only the PDF as it was sent is saved and nothing is emailed

## Undo and retries

- [x] Given an invoice marked paid, resent and then undone, when its PDF is downloaded, then it says "Total due"; when it is resent, then the emailed PDF and the email say it is due
- [x] Given a resend of a paid invoice, when the paid mark is undone, or undone and marked paid again with another method, between two tries, then both tries have the same key, body and file
- [x] Given an item queued before this shipped with paid true and no paidMark, when it runs, then the PDF is as it was sent and the email says "The invoice as sent is attached. It is marked paid. Thank you."
- [x] Given a paid invoice, when it is sent or resent, then the queue item has paidMark with the day and the method; an unpaid one has only invoiceId, emailId, paid and logoId
- [x] Given the API version from before this shipped, when it resends a paid invoice, then the queue item has no paidMark, so that version can still run it
- [x] Given an invoice that went out paid before issued_on existed, when it is resent, then paidMark has its send day in the time zone of the business

## Permissions

- [x] Given a tech who may resend their job's paid invoice, when they do, then the paid copy goes only to the address it was sent to, sentTo in the answer is null, and the PDF they can open is the one as it was sent
- [x] Given an owner of business A, when they resend business B's paid invoice, then they get 404 and nothing is queued

## Out of scope

- "Download PDF" of a paid copy: it stays the invoice as it was sent
- Screens (B336) and `went_out_paid` for the reader (B494); any change to 409 `sent_as_paid`
- Removing the `later` text from `messaging`, once no old item can run
- The logo in the PDF (below); telling a customer who got a paid copy that it was undone

## Later: the logo (B454, waits for #795)

Not part of B452: no test and no code until Edan answers issue #795.

- [ ] Given a business with a PNG or a JPG logo, when an invoice is sent, then its PDF has the picture above the business name, inside 160 x 48 points with its shape kept, and the name, address and phone are still there
- [ ] Given a business with no logo, or the logo reader off, when an invoice is sent, then its PDF is the same as today
- [ ] Given a logo, when the paid copy is made, then it has the logo too
- [ ] Given one document with a logo, when the real writer builds it twice at different times, then the bytes are the same
- [ ] Given the logo is replaced or removed between two tries, when the item runs again, then the email and its file are the same; a later resend has the logo of then
- [ ] Given a logo file that is gone or that Storage refuses, when the item runs, then the PDF has the business name only, and it is saved and emailed in that try
- [ ] Given Storage can't be reached for the logo, when the item runs, then tries 1 and 2 throw and email nothing, and try 3 saves and emails the PDF with the business name only
- [ ] Given a logo that is not a picture, is cut off or is over 4 million pixels, when the PDF is built, then it has the business name only and nothing throws
- [ ] Given a small PNG that unpacks to far more than its size says, when the PDF is built, then it is refused before it is unpacked in full, and the PDF has the business name only
- [ ] Given a logo that makes the PDF larger than 1 MB, when it is built, then the PDF is built without the logo; without a logo over 1 MB still throws
- [ ] Given a logo was left out, when the item logs, then the log has ids and a reason and never a link, path, token or name
- [ ] Given an invoice of business A, when its PDF is made with the id of a logo of business B, then files.logo_for_invoice answers null and the PDF has the business name only
- [ ] Given a pending logo, one whose file was removed, or an unknown id, when files.logo_for_invoice runs, then it answers null; a ready or replaced one of the business answers its path
- [ ] Given a call with a person's claims, when files.logo_for_invoice runs, then it is refused with 42501; authenticated, anon and service_role may not run it
- [ ] Given the logo reader, when it reads bytes, then it refuses any bucket but logos and any path that is not two uuids before a call, sends the key only to sign, follows no redirect and stops after 2 MB
- [ ] Given a replaced logo, when its public logo link is opened, then it still answers 404

Out of scope there: making a large logo smaller so it always fits, and the logo on the estimate.
