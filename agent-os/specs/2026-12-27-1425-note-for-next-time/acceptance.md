# Acceptance: a note for next time

- [ ] Given a tech closes a job as done with a note, then it is saved with the close; without one, or blank, nothing is saved
- [ ] Given the same close is sent twice, then there is one note
- [ ] Given a later job of that customer at that address, when its tech opens it, then the newest note shows with its author and day
- [ ] Given a later job of that customer at another address, or of another customer, then no note shows
- [ ] Given an offer that is not accepted, or a tech who is not on the job, then the API gives no note
- [ ] Given another business with the same customer phone, then it never reads the note (RLS)
- [ ] Given the author or an owner removes a note, then it no longer shows; anyone else gets not_found
- [ ] Given the customer is erased, then the note's text is gone
- [ ] Given a note, then no email, invoice, estimate, customer link or audit row holds its text
