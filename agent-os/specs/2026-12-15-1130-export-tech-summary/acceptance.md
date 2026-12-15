# Acceptance: Excel export gains a summary per tech sheet (B193)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F12 ("Sheets: jobs, summary per tech, ledger moves";
"Permissions: owner sees all; tech sees only own jobs") and F9 (jobs, revenue, cancel rate,
average per job, by tech); `reference/v0-acceptance.md` "F9, F12" ("The Excel file holds exactly
the jobs in the filtered list, and its totals match the screen"; "Canceled jobs count in the
cancel rate, not in revenue"; "A tech sees only their own numbers") and "Security and
permissions"; ADR 0010.

## Per tech sheet (API)

- [ ] Given an export, when the file is built, then it has the sheets Jobs, Summary and Per tech, in that order
- [ ] Given done jobs of two techs, when exported, then the Per tech sheet has one line per tech with jobs, done, canceled, amount and average, sorted by name
- [ ] Given a tech with done jobs of $50.00 and $300.25 and one canceled job, when exported, then their line shows 3 jobs, 2 done, 1 canceled, amount 350.25 and average 175.13 (17513 cents, half up)
- [ ] Given a tech with only canceled or open jobs, when exported, then their line shows amount 0 and an empty average
- [ ] Given two techs with the same name, when exported, then the Per tech sheet keeps one line per tech, not one per name
- [ ] Given jobs with no tech, when exported, then they show on one Unassigned line, last
- [ ] Given any filters, when exported, then the Per tech Jobs column adds up to the Summary jobs and the Amount column to the Summary amount, which equal `searchJobs` totals
- [ ] Given an export, when the file is built, then the Summary sheet has one line per business (Business, Jobs, Amount) and no tech lines
- [ ] Given filters that match no job, when exported, then the Per tech sheet has the header row only

## Permissions (API)

- [ ] Given a tech, when they export, then the Per tech sheet holds only their own line, never another tech's or an Unassigned line
- [ ] Given a user of business A, when they export, then the Per tech sheet never holds a tech or amount of business B
- [ ] Given a person active in two businesses, when they export with no businessId, then the Per tech sheet has a Business column and the same tech in both businesses gets one line per business, never added together

## Out of scope

- Tech share, parts and profit per tech (needs ledger data), ledger moves sheet, business names
  in the file, settlement export changes. See `shape.md`
