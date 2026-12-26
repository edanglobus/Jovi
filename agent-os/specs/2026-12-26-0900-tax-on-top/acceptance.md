# Acceptance: tax on top of the job's price

Each line becomes one test.

## Money rules (B718)

- [x] Given $100 and 825, then the tax is $8.25 and the total $108.25; half a cent rounds up; no rate is no tax
- [x] Given a cash job the tech was paid for, then their move is minus the business's share and the tax
- [x] Given a job the business was paid for, then the move is the tech's share, as without tax
- [x] Given an owner who does the job, then there is no move, with tax too
- [x] Given a business that keeps the tax, then the shares are the same as without tax
- [x] Given a business that splits it, then the tech's share is their percent of amount + tax, and the shares still add up to the amount

## Database (B718)

- [x] Given a done close with a rate, then the job keeps the rate and the tax, and the ledger move has the tax in it
- [x] Given a move or a tax that does not match the amount, rate and payer, then the close is refused
- [x] Given a correction of the amount, then the tax follows the rate it closed with; given another rate, then that one; the ledger gets the difference
- [x] Given the business's choice changes after a close, then a correction of that job still uses the choice it closed with
- [x] Given a closed job, then its tax can't be changed any other way
- [x] Given an open job priced at its approved estimate's total before this, then it gets the price before tax and the rate; an
      edited price or an ended job stays (a one-time change: run by hand on a scratch database, 2026-12-26)
- [x] Given a job closed before this, then it reads no tax, and a correction of it writes the same move as before
- [x] Given an estimate with tax is approved, then the price is its amount before tax and the job has its rate

## API (B718)

- [x] Given a rate on create or edit, then the job detail answers it; null clears it
- [x] Given a close with a rate, then the answer has rate, tax and total, and the preview before it has the same numbers
- [x] Given a close without a rate, then there is no tax, also when the job had one (an older app asks for all the customer paid)
- [x] Given the owner saves who keeps the tax, then the next read and the next close use it; a tech gets 403, another business's owner 404
- [x] Given -1, 10001 or 8.25, then 400
- [x] Given a tech closes their job, then their rate is taken; a tech who can't close gets 403
- [x] Given a taxed receipt, then the page and email show the total paid, and the page the tax; without tax they are as before
- [x] Given an invoice without an estimate, then its tax is as in `shape.md` for an open, a done and an old job

## Web (B719)

- [x] Given a saved rate, when New job opens, then Tax starts with it; a changed or emptied one is sent
- [x] Given a job with a rate, when the close form opens, then Tax starts with it, else with the saved one
- [x] Given an amount and a rate, then the form says the tax and what the customer pays, from the preview
- [x] Given "101" or "abc", then nothing is sent and the field says what to type
- [x] Given a done job with tax, then Money shows the price, the tax and the total; without tax it is as before
- [x] Given Settings, then the owner can choose who keeps the tax
- [x] Given Correct amount, then the owner can change the rate
- [x] Given a job with a rate, then the owner sees it on the job, open or done
- [x] Given a tech who can't read the business's details, when they close, then Tax starts with its saved rate too
- [x] Given the saved rate is still being read, then the job can't close without it; a read that fails leaves Tax
      empty and says so
- [x] Given a job with a rate, then a new estimate starts with it
- [x] Given a tech's question about a taxed job, then Accept and pay shows the price, the tax and what was paid, and asks for
      the new price before tax

## Phone (B720)

- [x] Given Close is pressed on Today, with no job page under it, then the job is read first and Tax starts with its rate; the
      job can't close before that read ends or fails
- [x] Given a saved rate, when New job opens, then Tax starts with it; a changed or emptied one is sent
- [x] Given a job with a rate, when the close form opens, then Tax starts with it, else with the saved one
- [x] Given an amount and a rate, then the form says the tax and what the customer pays, from the preview
- [x] Given "101" or "abc", then nothing is sent and the field says what to type
- [x] Given a done job with tax, then Money shows the price, the tax and the total; without tax it is as before
- [x] Given Settings, then the owner can choose who keeps the tax
- [x] Given a job with a rate, then the owner sees it on the job, open or done
- [x] Given a job with a rate, then a new estimate starts with it
