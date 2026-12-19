# Acceptance: Audit log (B06)

Each line becomes one test with the same words (pgTAP for the database, Vitest for the API port).
Tests are written before code. Source: `reference/v0-acceptance.md` Security ("Every amount
change, cancel and period close shows in the audit log with before and after") and
`reference/product-spec.md` 8.4, 8.6, 10 (append-only, even for the owner; triggers on all
business tables).

## Table and trigger

- [ ] Given the audit schema, when it is listed, then it has the table log with business, who, action, table, row, before, after, device and time
- [ ] Given any table with a business_id column, when its triggers are checked, then it has the audit trigger
- [ ] Given any table with the audit trigger, when its columns are checked, then it has a uuid id
- [ ] Given a token for a user, when a membership is updated, then the log holds a row with the business, the user, the action, the before row and the after row
- [ ] Given a business row, when it is inserted, then the log holds a row for that business with no before row
- [ ] Given a row, when it is deleted, then the log holds its before row and no after row
- [ ] Given no signed-in user, when a row changes, then the log row has no user

## Personal data (ADR 0011)

- [ ] Given any table with the audit trigger, when its columns are checked, then each one is listed as personal or not personal
- [ ] Given a column listed as personal, when its row is inserted, then the after row has "changed" for it and the real value for a column that is not personal
- [ ] Given a business phone, when it is updated, then the log keeps the column name and "changed" before and after, never the number
- [ ] Given an update, when the log row is written, then it lists the changed columns and keeps only those in before and after
- [ ] Given a row, when it is deleted, then the before row keeps the values of columns that are not personal
- [ ] Given a column that is not listed, when its row is written, then the log has "changed" for it
- [ ] Given record() with a personal or unknown key, when it runs, then that key is written as "changed", never the value, and the keys are its changed columns
- [ ] Given any table listed in audit.columns, when its columns are checked, then the list and the table have the same columns
- [ ] Given an update that changes no value, when it runs, then the log gets no row

## Append-only

- [ ] Given a log row, when anyone updates it, then the database refuses, even the table owner
- [ ] Given a log row, when anyone deletes it, then the database refuses, even the table owner
- [ ] Given a log row, when anyone updates or deletes it, then the database refuses, even the table owner (a grant given by mistake)
- [ ] Given the log, when anyone truncates it, then the database refuses
- [ ] Given the service role, when it updates or deletes a log row, then it is denied

## record()

- [ ] Given the service role, when it calls record() with a business, user, action, row, before, after and device, then the log holds exactly that row
- [ ] Given an action that is not lower case dotted words, when record() runs, then the database rejects it

## API port

- [ ] Given an entry, when the in-memory audit log records it, then it keeps the entry with the time from the clock
- [ ] Given an entry with values, when the in-memory audit log records it, then each value is "changed" and the keys are its changed columns
- [ ] Given a recorded entry, when the caller changes its object afterward, then the kept entry does not change
- [ ] Given an entry with an action that is not lower case dotted words, when it is recorded, then it is rejected
- [ ] Given before or after that is not an object, when it is recorded, then it is rejected

## Permissions

- [ ] Given a signed-in user of business A, when they read the log, then they are denied
- [ ] Given a signed-in user, when they insert into the log directly, then they are denied
- [ ] Given the anon role, when it calls record(), then it is denied
- [ ] Given the anon role, when it reads the log, then it is denied
- [ ] Given a signed-in user, when they call record(), then they are denied

## Out of scope

- Postgres adapter of the `AuditLog` port: the API has no DB client yet. It comes with the first
  module that writes to the DB (B07)
- Activity screen and who may read the log (later, with that screen)
- Audit rows for amount change, cancel and period close: they come from the triggers on the jobs,
  ledger and settlement tables (B16, B17, B18), checked by the trigger test above
- `device` on trigger rows (only `record()` takes one). The API can pass it in a session setting
  when it gets its DB client (B07)
- `record()` is granted to `service_role` only. The API's limited DB role (rls standard) gets the
  grant when it is created with the DB client (B07)
- `identity.users` has no `business_id`, so phone or name changes get no trigger row. The API
  records them with `record()` when it changes them
- Truncate of a business table writes no audit row; only CI migrations could run one
- The owner can still drop or disable the triggers in a migration; only CI runs migrations
- Values for action data in `record()` (an export's row count): keys that are not columns of a
  listed table are kept as `"changed"` today. Decide how to keep safe action data with B27 export
- Partitions by month and cold storage (above 1,000 businesses, 8.4)
