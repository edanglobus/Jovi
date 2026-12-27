# Acceptance: the 18 design changes, phone and shared parts

Each line becomes one test with the same words.

## 1. The address comes first

- [x] Given a job page, then its head has the street and, under it, the city, over Directions
- [x] Given an address with no comma, then the head shows it whole on one line
- [x] Given a job page, then "Know before you go" comes before the business's name

## 2. Closing starts with the price told

- [x] Given a job with a told price, when a tech opens Close the job, then the price is filled in and says it was told on the phone
- [x] Given the told price, when they type another one, then the label is "Price" and the close sends what they typed
- [x] Given the told price, when they clear it, then it stays empty and Close job is off
- [x] Given a job with no told price, then the price starts empty
- [x] Given an owner closes a tech's job, then the price starts with the told one
- [x] Given the told price and Cash, then the split shows and the close sends that price
- [x] Given the told price is read late, then it fills in, and one typed before stays
- [x] Given the office changes the price while an owner closes, then the new one shows and is sent
- [x] Given the parts question is open, when the told price changes, then the question goes and nothing is sent
- [x] Given a customer who canceled, then no price shows and none is sent
- [x] Given the page, then the split comes right after how they paid, then Tax, Parts and Photo
- [x] Given no tax, then the Tax row says "No tax" with Add, and Add opens the field
- [x] Given a rate, then the Tax row says it with Edit; given a wrong or unread one, then the field is open

## 7. A message after Assign

- [x] Given a job is assigned, then "Lucy Hart sent to Chris" shows over the tab bar with Change
- [x] Given a job is moved to another tech, then the same message names the new tech
- [x] Given Change is pressed, then "Change the tech" opens for that job and the message goes
- [x] Given the owner takes it themselves, then it says it is their job now
- [x] Given a job whose customer has no name, then the message names the job
- [x] Given 6 seconds, then the message goes; given a new one, then it starts again
- [x] Given the person logs out, then the message goes
- [x] Given an offer or a job taken back, then there is no message with Change

## 12, 14, 15. Buttons and chips

- [x] Given the main button, then it is blue with white words, and darker while pressed (phone and web)
- [x] Given the main button is off, then it is gray and not faded (phone and web)
- [x] Given a working button, then a spinner takes the icon's place, the word changes and a press does nothing (phone and web)
- [x] Given a chosen filter chip, then it has the blue line, fill and words of a chosen choice chip (phone and web)
- [x] Given a web page with its own main button, then New job is a second button there

- [x] Given the close form with no price or no way of paying, then the footer says which is missing (phone and web)
- [x] Given a correction with nothing changed or no reason, a share not changed, a resend with nobody picked, an answer with no
      price or an empty message to us, then a line over the off button says so
- [x] Given a call on its way, then its button says "Closing", "Saving", "Sending", "Creating" or "Checking"

## 13. Button order on the phone's job page

- [x] Given an open job, then its buttons stand main first and Cancel job last, in red words
- [x] Given Cancel job is pressed, then it asks why, and the cancel goes with the reason
- [x] Given a person without `job.cancel`, then there is no Cancel job

## 3. A tech's Money

- [x] Given a tech, then Money shows what they earned this week, then the balance with a reason per job, then Look back
- [x] Given a job line, then the API answers its job number and what was paid, to whom, and what the tech keeps
- [x] Given a job corrected since, then its lines show dates, not a reason that doesn't add up
- [x] Given the tech owes the business, then a line that adds to it has no minus
- [x] Given the week is refused or fails, then its card is not there and the balance still is

## 4. Closing with no signal

- [x] Given the split was read before the signal went, then the done page shows it with one line that it sends by itself
- [x] Given no signal from the start, then it shows what was paid, says when the split comes, and makes up no split

## 6. An owner fixes a closed job from the phone

- [x] Given a person who may change a closed amount, then Fix the amount opens the sheet; given another, then the page says
      to tell the owner
- [x] Given the sheet opens, then the price is the closed one, and the line over Save says what is missing
- [x] Given a new price, then the API's split shows before and after, never an older price's
- [x] Given Save, then the price and the reason are sent once, also after a lost answer, and the page behind reads again
- [x] Given parts above the new price, then it asks first
- [x] Given a job with tax, then the price says it is before tax and what the customer pays shows
- [x] Given an owner did the job, then no tech is named
- [x] Given the API refuses, then what is typed stays and the page says why

## 18. Large text on the job page

- [ ] Given large text, then only the step they are on is written, with its place among the steps

## Out of scope

- New tables. Only the money lines (3) get new fields
