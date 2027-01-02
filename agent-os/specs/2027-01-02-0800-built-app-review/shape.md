# Shape: before and after review of the built app (B1013 to B1020)

Edan, 2027-01-02, to pictures 60 to 68 of the built app: "Looking good". Pictures: `design/v4/servlex-look/round-10`.
Only the new look changes (ADR 0028). No API or database change.

## Decisions

- **61 Giving a job.** The sheet uses the rows of the job's own page: who is free first on top in green, "I'll take it"
  last, one light blue "Give". A move (a job someone holds) keeps its words: "Move" is not "Give"
- **62 Offer page.** Says only what a tech may know before yes (F2), the same as the offer on Today. No miles
- **60 First steps.** One line once the day has a job. Open goes to the next step. The full list stays on the first day
- **63 Notifications.** What came and what work it is in the title, when the job is under it, when it came on the right.
  The words come from `@jovi/shared`, so web and phone say the same. No customer names, as before
- **64 to 66 Works alone.** The same rule as Today: the only tech is the person. Money also needs no open balance, so a
  tech who left and is owed still shows with Settle up. Until the team is read, the page is as before
- **Paid** in Money is what customers paid for done jobs, from the jobs table's totals, in the business's time zone
- **67** The card is low only while Get started is open
- **68** History opens on All time; a year in the address still wins
