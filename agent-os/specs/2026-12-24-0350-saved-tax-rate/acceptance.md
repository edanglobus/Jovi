# Acceptance: a saved tax rate for the business (B487)

Each line becomes one test with the same words, except the one marked "Real browser". Rules: `shape.md`.
"The rate" is the business's saved `taxBasisPoints`.

## API

- [ ] Given a business with no rate, when its details are read, then `taxBasisPoints` is left out
- [ ] Given the owner sends `taxBasisPoints` 825, then the answer and the next read have 825; the same with 0 and 10000
- [ ] Given a saved rate, when null is sent, then the answer and the next read leave it out
- [ ] Given a saved rate, when only the name is sent, then the rate stays; when only the rate is sent, then the name, phone, address and settle-up day stay
- [ ] Given `taxBasisPoints` is -1, 10001, 8.25 or "825", when it is sent, then the answer is 400 `validation_failed` and nothing is saved

## Database

- [ ] Given a rate out of range, when `identity.update_business` is called with it, then it answers `invalid_tax_rate` and nothing is saved; when it is written directly, then the check refuses it
- [ ] Given the API version from before, when it calls `identity.update_business` with 11 values, then it works and the rate is kept
- [ ] Given the rate changes, then the audit log has one row with the owner as actor; the same rate sent again adds none
- [ ] Given a draft and a sent estimate and an invoice with a rate of 825, when the business's rate is changed or cleared, then their rate, tax, total and `updated_at` are the same

## Settings (web)

- [ ] Given no rate, when Settings, Business shows, then an Estimates card has a Tax rate row that says "Not set" with Add
- [ ] Given a rate of 825, when the page shows, then the row says "8.25%" and that it is filled in on new estimates
- [ ] Given the row is open, when "7.5" or "7.5%" is saved, then one PATCH sends only `{ taxBasisPoints: 750 }`, and the row closes and shows "7.5%"
- [ ] Given a saved rate, when the field is emptied and saved, then the PATCH sends null and the row says "Not set"
- [ ] Given no rate, when "0" is saved, then the PATCH sends 0 and the row says "0%"
- [ ] Given "101", "8.255" or "abc", when Save is pressed, then nothing is sent and the field says "Use 0 to 100, like 8.25"
- [ ] Given the API refuses `taxBasisPoints`, when the save answers, then the same line shows under the field and the typed text stays
- [ ] Given a saved rate of 825, when "8.25" is typed over "8.25%" and Save is pressed, then nothing is sent and the row closes

## A new estimate (web)

- [ ] Given a rate of 825 and an open job with no estimate, when the page opens, then Tax reads "8.25%", Save draft is off, and following a link asks nothing
- [ ] Given the filled in rate, when an item is typed and Save draft is pressed, then `createEstimate` is sent with `taxBasisPoints` 825 and the page shows the API's totals
- [ ] Given the filled in rate, when Tax is changed to "5" or emptied, then the create sends 500 or 0
- [ ] Given something typed and then put back to how the form started, then nothing is unsaved
- [ ] Given no rate, when the page opens, then Tax is empty and a save sends 0, as before
- [ ] Given a rate of 825 and a draft with 0 or 700, when the page opens, then Tax reads the draft's own rate and the business isn't asked for its rate; the same for a new version
- [ ] Given a done or canceled job with no estimate, when the page opens, then the business isn't asked for its rate
- [ ] Given the rate is still loading, when the page opens, then it shows loading and no form
- [ ] Given the rate can't be read, when the page opens, then it says the estimate couldn't load, and Try again reads the rate again and shows the form with it
- [ ] Given typed text, when the rate is read again and is another one, or that read fails, then the typed text and Tax stay

## The shared form

- [ ] Given a start rate, when `estimateForm` makes a new form, then Tax is that rate as text; given a saved estimate, then its own rate wins, also 0
- [ ] Given a form as it started with a rate, when `estimateFormChanged` and `pricedAmountsChanged` are asked with that rate, then both are false; with another Tax typed, both are true

## Permissions

- [ ] Given a tech or dispatcher of business A (no `business.manage`), when they send `taxBasisPoints`, then they get 403 `permission_denied` and nothing is saved
- [ ] Given the owner lost `business.manage` after the token was issued, when they send it, then they get 403 (checked live)
- [ ] Given the owner of business B, when they send it for business A, then they get 404 `not_found` and A is unchanged
- [ ] Given the changed database function, then only `jovi_api` may run it, and a member can't write the column directly
- [ ] Given a person without `business.manage` who may build estimates, or a 403 on the read, when a new estimate opens, then Tax is empty and the form works; without the right the rate isn't asked for

## Small windows

- [ ] Real browser at 390 and 1440 px (looked at, no test): the row, open and closed, lines up with the others, and the new estimate looks as before with Tax filled in

## Out of scope

- The phone: its estimate screens don't exist yet (B485). A tech has no `business.manage`, so B485 needs a way for them to get the rate
- Invoices with no estimate (`shape.md`, "Invoices"): needs an answer to "does the job's price include tax?"
- More than one rate, a rate by state or ZIP, items without tax, looking the rate up, tax reports
- Asking for the rate in setup
