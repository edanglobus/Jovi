# Acceptance: Invoice PDF name

Each line becomes one test with the same words. Tests are written before code.

## The invoice link

- [x] Given sent invoice 1042 with its PDF saved, when its link is asked for, then the link is signed with the download name "Invoice 1042.pdf", the caller's own token and 60 seconds
- [x] Given a replaced version with its PDF saved, when its link is asked for, then its name has the invoice's number too
- [x] Given a draft or a sent invoice with no file yet, when its link is asked for, then it answers 409 as before and nothing is signed

## The storage port

- [x] Given a download name, when Supabase signs a read link, then the url ends in `&download=Invoice%201042.pdf`, and the sign request has the same path and body as without a name
- [x] Given a name with a slash, a quote, a line break, `&` and `#`, when a read link is signed, then the url has one `download` value that decodes to that name, and its path and `token` do not change
- [x] Given no download name, when Supabase or the fake signs a read link, then the url has no `download`
- [x] Given a download name, when the fake signs a read link, then the url has it and the call is kept with it

## Permissions

- [x] Given a tech not assigned to the job, or an owner of another business, when they ask for the link, then they get 404 and nothing is signed

## Out of scope

- Names for job photos, receipts and exports: their links stay as they are
- Estimate PDFs: the API makes none
- The name of the PDF attached to the email
- Changes in `apps/web` and the phone app
