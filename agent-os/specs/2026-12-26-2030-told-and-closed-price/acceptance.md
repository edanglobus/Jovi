# Acceptance: a closed job shows the price told and the closing price (B795)

## Shared

- [x] Given a told price and another closing price, then both are answered as text, without ".00" on whole dollars
- [x] Given no told price, no closing price, or two equal ones, then there is nothing to show; $0 told is a price

## Database

- [x] Given a job told $200 and closed at $100, then its detail still has the price told

## Web: Money in the job panel

- [x] Given a job told $150 and closed at $220, then Money shows "Told $150, closed at $220", also for a person who can't correct it
- [x] Given a tax, then the line compares the prices before tax and says so
- [x] Given no told price or the same one, then there is no such line
- [x] Given a corrected amount, then the line has the corrected amount

## Phone: Money in Past job

- [x] Given a job told $150 and closed at $220, then the Money card shows "Told $150, closed at $220"
- [x] Given a tax, then the line compares the prices before tax and says so
- [x] Given no told price or the same one, then there is no such line

## Permissions

No change: `getJobDetail` needs `job.view_all`.

## Out of scope

- The jobs lists, history, exports and Insights; a notice to the owner
