# Acceptance: "Nice work"

- [x] Given a done job of a tech, when the owner presses "Nice work", then it is saved and the card says it was sent
- [x] Given own words, then those are sent, trimmed, at most 300 characters; blank can't be sent
- [x] Given the same thanks is sent twice, then there is one; another one on the same job is refused
- [x] Given a job that is open, canceled, imported, a copy, or done by the caller, then there is nothing to send
- [x] Given a tech who left the business, then nothing can be sent, and one sent before still shows
- [x] Given a tech, another business or a disabled member, then they can't send and don't see the owner's side
- [x] Given the tech's 100th or 200th done job here, then the card and the message say so; the 99th and 101st don't
- [x] Given a thanks, when the tech opens Today, then it shows who, the job type and number, the words, and no customer data
- [x] Given "Got it", then it is gone from Today and the owner sees that it was read; it fails, then it stays and says so
- [x] Given somebody else's thanks, then "Got it" gives not_found
- [x] Given the customer or either person is erased, then the words are gone
- [x] Given a thanks, then no audit row holds its words
