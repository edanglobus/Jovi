# Acceptance: a note for next time

- [x] Given a tech closes a job as done with a note, then it is saved with the close; without one, or blank, nothing is saved
- [x] Given the same close is sent twice, then there is one note
- [x] Given a later job of that customer at that address, when its tech opens it, then the newest note shows with its author and day
- [x] Given a later job of that customer at another address, or of another customer, then no note shows
- [x] Given an offer that is not accepted, or a tech who is not on the job, then the API gives no note
- [x] Given another business with the same customer phone, then it never reads the note (RLS)
- [x] Given the author or an owner removes a note, then it no longer shows; anyone else gets not_found
- [x] Given the customer is erased, then the note's text is gone
- [x] Given a note, then no email, invoice, estimate, customer link or audit row holds its text
- [x] Given a job a tech added themself, then only their own note shows (B435)
- [x] Given the close form, then the note is optional, at most 300 characters, and says who sees it
- [x] Given a note on the open job, on the phone (tech, owner) and the web, then it reads "You know this one" to who wrote it, else "Good to know", with Remove only for who may
- [x] Given Remove fails, then the note stays and the question says so
