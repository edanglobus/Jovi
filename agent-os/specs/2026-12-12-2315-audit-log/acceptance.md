# Acceptance: Audit log (B06)

Each line becomes one test with the same words (pgTAP for the database, Vitest for the API port).
Tests are written before code. Source: `reference/v0-acceptance.md` Security ("Every amount
change, cancel and period close shows in the audit log with before and after") and
`reference/product-spec.md` 8.4, 8.6, 10 (append-only, even for the owner; triggers on all
business tables).

## Table and trigger

- [ ] Given the audit schema, when it is listed, then it has the table log with business, who, action, table, row, before, after, device and time
- [ ] Given any table with a business_id column, when its triggers are checked, then it has the audit trigger
- [ ] Given a token for a user, when a membership is updated, then the log holds a row with the business, the user, the action, the before row and the after row
- [ ] Given a business row, when it is inserted, then the log holds a row for that business with no before row
- [ ] Given a row, when it is deleted, then the log holds its before row and no after row
- [ ] Given no signed-in user, when a row changes, then the log row has no user

## Append-only

- [ ] Given a log row, when anyone updates it, then the database refuses, even the table owner
- [ ] Given a log row, when anyone deletes it, then the database refuses, even the table owner
- [ ] Given the log, when anyone truncates it, then the database refuses
- [ ] Given the service role, when it updates or deletes a log row, then it is denied

## record()

- [ ] Given the service role, when it calls record() with a business, user, action, row, before, after and device, then the log holds exactly that row
- [ ] Given an action that is not lower case dotted words, when record() runs, then the database rejects it

## API port

- [ ] Given an entry, when the in-memory audit log records it, then it keeps the entry with the time from the clock
- [ ] Given a recorded entry, when the caller changes its object afterward, then the kept entry does not change
- [ ] Given an entry with an action that is not lower case dotted words, when it is recorded, then it is rejected

## Permissions

- [ ] Given a signed-in user of business A, when they read the log, then they are denied
- [ ] Given the anon role, when it reads the log, then it is denied
- [ ] Given a signed-in user, when they call record(), then they are denied

## Out of scope

- Postgres adapter of the `AuditLog` port: the API has no DB client yet. It comes with the first
  module that writes to the DB (B07)
- Activity screen and who may read the log (later, with that screen)
- Audit rows for amount change, cancel and period close: they come from the triggers on the jobs,
  ledger and settlement tables (B16, B17, B18), checked by the trigger test above
- Partitions by month and cold storage (above 1,000 businesses, 8.4)
