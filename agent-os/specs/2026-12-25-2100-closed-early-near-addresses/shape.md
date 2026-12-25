# Shape: jobs closed early, addresses near the business first (B627, B626)

Edan's QA pass of 2026-12-25 (issue #914), points 7 and 8. Web and phone.

## B627 A job closed before its day

A job planned for Dec 27 and done on Dec 24 was listed under Dec 27: money of today sat on a day that had not come.

- `jobs.shown_start`: a **done** job closed on an earlier business day than planned stands at its close.
  Everything else stands where it did: done later or the same day, canceled, open, and "now" jobs
- Used by the job lists, their date filters, the Jobs table's days, the calendar, Today's totals and a
  customer's last job. Insights go by the closing day already; the weekday and hour filters keep the planned
  time, since they answer "when do customers need us"
- `plannedStart` (contract, optional) is there only then, and the apps write the original day in gray:
  - the job panel (web) and Past job (phone): `Closed on Dec 24 · Originally scheduled for Dec 27`
  - rows of lists, calendars and Today, where there is less room: `Originally Dec 27`
- The planned time itself is not changed

## B626 Addresses near the business first

- The API asks Google around the place where the business works (a circle of 50 km, a preference and not a limit)
  and puts the closest first
- That place is the middle (median) of its newest 100 picked addresses. Before the first one: its own address from
  Settings, else its newest job's address, looked up once. Nothing known: as before
- Kept in memory for ten minutes per business. A failure only loses the order, never the suggestions

## Out of scope

Suggestions in the other address fields come with those fields (clients in B620, Edit job in B628). Countries
other than the US wait for Edan. The phone's own location is not asked for.
