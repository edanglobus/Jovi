# Acceptance: tax on top of the job's price

Each line becomes one test.

## Money rules (B718)

- [ ] Given $100 and 825, then the tax is $8.25 and the total $108.25; half a cent rounds up; no rate is no tax
- [ ] Given a cash job the tech was paid for, then their move is minus the business's share and the tax
- [ ] Given a job the business was paid for, then the move is the tech's share, as without tax
- [ ] Given an owner who does the job, then there is no move, with tax too
- [ ] Given a business that keeps the tax, then the shares are the same as without tax
- [ ] Given a business that splits it, then the tech's share is their percent of amount + tax, and the shares still add up to the amount

## Database (B718)

- [ ] Given a done close with a rate, then the job keeps the rate and the tax, and the ledger move has the tax in it
- [ ] Given a move or a tax that does not match the amount, rate and payer, then the close is refused
- [ ] Given a correction of the amount, then the tax follows the rate it closed with; given another rate, then that one; the ledger gets the difference
- [ ] Given the business's choice changes after a close, then a correction of that job still uses the choice it closed with
- [ ] Given a closed job, then its tax can't be changed any other way
- [ ] Given a job closed before this, then it reads no tax, and a correction of it writes the same move as before
- [ ] Given an estimate with tax is approved, then the price is its amount before tax and the job has its rate

## API (B718)

- [ ] Given a rate on create or edit, then the job detail answers it; null clears it
- [ ] Given a close with a rate, then the answer has rate, tax and total, and the preview before it has the same numbers
- [ ] Given a close without a rate, then there is no tax, also when the job had one
- [ ] Given the owner saves who keeps the tax, then the next read and the next close use it; a tech gets 403, another business's owner 404
- [ ] Given -1, 10001 or 8.25, then 400
- [ ] Given a tech closes their job, then their rate is taken; a tech who can't close gets 403
- [ ] Given a taxed receipt, then the page and email show the total paid, and the page the tax; without tax they are as before
- [ ] Given an invoice without an estimate, then its tax is as in `shape.md` for an open, a done and an old job

## Web (B719) and phone (B720)

- [ ] Given a saved rate, when New job opens, then Tax starts with it; a changed or emptied one is sent
- [ ] Given a job with a rate, when the close form opens, then Tax starts with it, else with the saved one
- [ ] Given an amount and a rate, then the form says the tax and what the customer pays, from the preview
- [ ] Given "101" or "abc", then nothing is sent and the field says what to type
- [ ] Given a done job with tax, then Money shows the price, the tax and the total; without tax it is as before
- [ ] Given Settings, then the owner can choose who keeps the tax
- [ ] Given Correct amount, then the owner can change the rate (web)
