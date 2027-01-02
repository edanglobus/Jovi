# 0026 A job passed to another business is two jobs with one balance

Status: accepted (Edan, 2026-12-26, with spec 2026-12-26-1000-pass-to-business)
Date: 2026-12-26

## Context

A business passes a job to another business, which gives it to its own tech. Every table has one `business_id`, and RLS, techs, offers,
the calendar, the close and the ledger all count on it. Both businesses must see the same balance, and the customer stays the sender's.

## Decision

- The receiver gets its own job, tied to the sender's by `dispatch.passes`, the one table that names two businesses. Only functions read it,
  one side at a time
- The balance between them is written once, in the sender's ledger, as for any outside tech (ADR 0024). The receiver reads those rows
- One close writes both jobs and both ledgers in one transaction. The sender's job is always locked first

## Options not taken

- **One job seen by two businesses**: every policy, list, calendar, report and export would need a second case, and one forgotten reader shows
  one business's data to the other
- **A line in each ledger**: two append-only books that a bug or a correction can make disagree
- **A trigger that copies changes**: it locks the two jobs in the opposite order from the sender's doors, so they can deadlock

## Consequences

- The receiver's features work on the copy with no second path, but each door that writes a copy must go through the pass
- The copy needs a customer row that is hidden from every customer reader, and a test that walks those readers
- Only the sender can settle up or correct. The receiver sees the result

## Update, 2027-01-02

Edan decided that two businesses connect first (one invites, one accepts) before any job passes, and that the split can change on each job.
The decision above does not change: still two jobs and one balance. What changes is how the link between the businesses is made.
