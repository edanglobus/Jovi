# Acceptance: Tech ledger lines name the job type (B142)

Sources: `reference/v0-acceptance.md` F5 ("A tech sees exactly the same balance and lines as the
owner, and only their own"), `reference/product-spec.md` F5 ("Dani owes the business $430 ...
with jobs"), issue #131 (coordinator default: job type and number with the date, corrections
keep "Amount corrected", no customer name or address). API lines test the route and the SQL
(`ledger.routes.test.ts`, DB test); app lines test `features/money/lines.test.ts`.

## API (F5)

- [ ] Given a tech's `job` entry, when they list their ledger entries, then the entry answers `jobTypeName` with the job's type name
- [ ] Given a `correction` entry, when it is listed, then it answers the same job's type name
- [ ] Given an entry with no job, when it is listed, then `jobTypeName` is null
- [ ] Given a job whose type was deleted after the close, when its entry is listed, then it still answers the type name
- [ ] Given a listed entry, when it answers, then it holds no customer name, phone or address
- [ ] Given the answer, when it is checked against the contract, then every entry matches `listedLedgerEntrySchema` and the page order and cursor are as before

## App (F5)

- [ ] Given a `job` entry with type "Repair", when it shows, then it reads "Repair", its date and its signed amount
- [ ] Given a `correction` entry with type "Repair", when it shows, then it reads "Amount corrected" with "Repair · <date>" and its signed amount
- [ ] Given an entry with no type name, when it shows, then it reads "Job" or "Amount corrected" with its date, as before

## Permissions

- [ ] Given a tech, when they ask another tech's lines without seeing every balance, then they get 404 and no type names
- [ ] Given someone who sees every balance (the owner), when they list a tech's lines, then each entry answers its type name
- [ ] Given a person in business A, when they ask business B's lines, then they get 404 and no type names

## Out of scope

- The job number on a line ("· #1042"): jobs have no number yet. Depends on B155
- Tapping a line to open its job: the tech's job screen answers active jobs only and there is
  no design for a closed job on the tech's phone (asked in `needs-edan`)
- Type names on `getSettlement` entries (past settle-ups on the phone are not built)
- Customer name, address or phone on a line: never (issue #131)
