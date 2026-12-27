# Shape: a note for next time

Edan, 2026-12-27: all four "human touch" ideas; this is idea 2 ("2-a-note-for-next-time.png" in the
project files). For the first update after the Dec 27 release.

A tech learns things at the door that the next visit needs: "Side gate sticks, lift it. Max barks but
he's friendly." Today that knowledge is lost.

## What

- **Closing a job** (done, phone and web) has one optional text, "Good to know next time", at most 300
  characters, with "Whoever goes to Lucy's next sees this. Lucy doesn't."
- **The next job** of the same customer at the same address shows the newest note before the visit,
  in "You know this one" when the reader wrote it, else "Good to know", with who wrote it and when

## Rules

- Same customer **and** same address: a note about a gate is wrong at another house. Addresses are
  compared trimmed and without case; when in doubt no note shows
- Only who may see the open job's address sees the note: the tech on the job and who has `job.view_all`.
  An offer, before it is accepted, does not show it. A tech whose job is closed no longer sees it
- The customer never gets it: not in emails, invoices, estimates, links or exports sent to them
- Owner and author can remove a note; a wrong or unkind one must not stay
- Erasing the customer erases the notes; erasing a tech keeps the note and removes the name
- Personal data: never in the audit log, only `"changed"`
- Written with the close in one step: a repeated close never writes two notes, a failed close none

## Not here

- Editing a note, photos on a note, notes without a job
