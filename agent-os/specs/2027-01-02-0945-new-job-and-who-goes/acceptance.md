# Acceptance: New job and Who goes

## New job (B1033 phone, B1034 web)

- [x] Given New job is opened, when nothing is pressed, then Now is picked and the button says "Next: phone"
- [x] Given a known customer, when they are picked and then a job type, then the phone's button says "Choose who goes"; on the web the team is beside it, so the button says who is asked
- [x] Given two letters in Name, when a customer fits, then the list floats over the page and no field moves
- [x] Given Price is being typed, when another row or an empty place is pressed, then the value is saved with no extra press
- [x] Given a phone with 8 digits, when the next row is pressed, then the digits stay and "2 digits missing" is said, also to a screen reader
- [x] Given Car key with a car typed, when the type changes to Rekey and back, then the car is still there, and only the current type's answers are sent
- [x] Given a job type with questions, when it is picked, then only its own questions show under it
- [x] Given a typed price, when the job type changes, then the typed price stays
- [x] Given Other time, when it is opened and closed with no change, then the time is still Now
- [x] Given Other time, when a day, an hour and minutes are picked, then the pill says them in the business's time zone
- [x] Given today and a time that has passed, when it is picked, then the next 5 minutes ahead are picked
- [x] Given a screen reader or a keyboard, when Other time is open, then the day, hour and minutes can be read and changed
- [x] Given a customer with past jobs, when they are picked, then the source is "Came back"; given the owner picked a source, then it stays
- [x] Given note, urgent, apartment or gate, email, tax or length is filled in, when the page shows, then the row Note and more says it
- [x] Given the car or the source is empty, when its name or any place in its row is pressed, then it opens, not only from Add
- [x] Given a note in Note and more, then its first line stands beside its name
- [x] Given a past job of a whole amount, when the customer is known, then the web says "$220" as the phone does, with no cents
- [x] Given anything typed, when Cancel is pressed, then the phone asks, and Save for later keeps every field; the web closes and Undo brings every field back
- [x] Given a phone 360 wide, when the parts are filled in, then nothing goes out at the side (a long address ends at its row's edge)
- [ ] Given large text on a real iPhone, when every part is filled in, then nothing is cut

## Who goes (B1035 phone, B1036 web)

- [x] Given three techs, when the page opens, then each has the line of the day and Free or Busy until, and "I'll take it" is last. On the web the owner's own column, You, is first, with "I'll take it" at the job's time
- [x] Given nobody is picked, when the button is pressed, then everyone free is asked
- [x] Given two techs are picked, then the button says "Ask Chris and Dana"; given three, then "Ask all 3"
- [x] Given two techs are asked, when one says yes, then the job is theirs and the other can't take it
- [x] Given a known customer with a note or an email typed, when another number is typed over theirs, then neither goes with the new customer's job
- [x] Given a wrong value in Note and more, when Choose who goes is pressed, then New job stays and the row says so
- [x] Given Decide later or "I'll take it" fails, then the ones picked before are still picked
- [x] Given this release, when Who goes shows, then there is no WhatsApp and no Outside
- [x] Given one more person is asked, then their row says "Asked" at once
- [x] Given a long customer name, when Ask more people is open, then the way back is one line that ends with three dots
- [x] Given Take is pressed, when it is saved, then the owner has the job and nobody else was asked
- [x] Given Decide later, when it is pressed, then the job is saved with nobody on it
- [x] Given a caller without `job.assign`, when they open New job, then there is no Who goes

## The line of the field being typed in (every form, phone and web)

- [x] Given a field is typed in, then its line is 1 px in the soft blue `border/focus`, 3 to 1 on the page and the card in Light and Dark, and nothing in the form moves
- [x] Given a row of a card is typed in, then the line stands a little inside the row, with round corners
- [x] Given the field has a mistake, then its red line stays

## One send (B1037, API), the release after

- [ ] Given two techs and a business are picked, when the page shows, then the tabs say how many and the button says "Ask all 3"
- [ ] Given a split above the limit, when it is set, then the app says the most it can be
- [ ] Given techs, connected businesses and people by link in one send, when it is saved, then the job has nobody and each was asked once
- [ ] Given two say yes at once, when both arrive, then one has the job and the other gets 409, whatever kind they are
- [ ] Given one has it, when the others look, then it says the job is taken, with no customer detail
- [ ] Given the same `Idempotency-Key` twice, when it is sent, then there is one job and one set of asks
- [ ] Given one of them can't be asked, when it is sent, then nothing is saved and the answer says which one
- [ ] Given a business of another owner that is not connected, when it is asked, then 404
- [ ] Given a link in the send, when it is opened before the yes, then there is no price and no customer on it
- [ ] Given "I'll take it" while others are asked, when it is pressed, then the asks end
