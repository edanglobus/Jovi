# Shape: a note for next time

Edan, 2026-12-27: all four "human touch" ideas; this is idea 2 ("2-a-note-for-next-time.png" in the
project files). For the first update after the Dec 27 release.

A tech learns things at the door that the next visit needs: "Side gate sticks, lift it. Max barks but
he's friendly." Today that knowledge is lost.

## What

- **Closing a job** (done, phone and web) has one optional text, "Good to know next time", at most 300
  characters, with "Whoever goes to Lucy Hale next sees this. The customer doesn't."
- **The next job** of the same customer at the same address shows the newest note before the visit,
  in "You know this one" when the reader wrote it, else "Good to know", with who wrote it and when

## Rules

- Same customer **and** same address: a note about a gate is wrong at another house. Addresses are
  compared trimmed and without case; when in doubt no note shows
- Only who may see the open job's address sees the note: the tech on the job and who has `job.view_all`.
  An offer, before it is accepted, does not show it. A tech whose job is closed no longer sees it
- The customer never gets it: not in emails, invoices, estimates, links or exports sent to them
- On a job a tech added themself, only their own notes show: another's would tell that the business
  already knew the customer (B435)
- An owner needs `customer.view` too, as for the customer's name
- Remove asks first. A note already gone counts as removed
- Owner and author can remove a note; a wrong or unkind one must not stay
- A copy of another business's job keeps no note: nobody here could read or erase it
- Erasing the customer erases the notes; erasing a tech keeps the note and removes the name
- Personal data: never in the audit log, only `"changed"`
- Written with the close in one step: a repeated close never writes two notes, a failed close none

## Not here

- "Your last job here" from the picture: past jobs are on the customer's page
- Editing a note, photos on a note, notes without a job
