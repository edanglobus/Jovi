# Acceptance: an invoice PDF over 1 MB fails at once (B704, B705)

Each line becomes one test with the same words. Rules: `shape.md`.

## The writer (`pdf.test.ts`)

- [ ] Given a document that gives a file over 1 MB, when it is built, then the writer throws with the reason `pdf_too_big`; at 1 MB exactly it does not

## The handler (`invoice-files.test.ts`)

- [ ] Given an invoice whose PDF is over 1 MB, when the item runs, then it is settled as failed at once, nothing is saved or emailed, and the item is not tried again
- [ ] Given that invoice, when the item runs, then one error is logged and reported with the reason `pdf_too_big`, ids only
- [ ] Given a paid copy over 1 MB, when the item runs, then the PDF as sent is saved, nothing is emailed and it is settled as failed
- [ ] Given a PDF that can't be built for another reason, when the item runs, then nothing is settled and the queue tries it again
- [ ] Given a PDF over 1 MB and settling that throws, when the item runs, then the queue tries it again

## The test's clock (`email-cap.db.test.ts`)

- [ ] Given a run that starts before UTC midnight and ends after it, when the file runs, then every test passes (checked by hand with a moved start, see `tasks.md`)

## Permissions

No route, table, function or grant changes. The mark and the notice keep the rules of B451.

## Out of scope

- Telling the owner why it failed (question in `shape.md`)
- Making the file smaller, or checking the size before the send
