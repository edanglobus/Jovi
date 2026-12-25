# Acceptance: Edit job changes the whole job

- [x] Given an open job, when Edit job opens (web and phone), then it shows its address, price, notes, Urgent and lead source
- [x] Given one of them changes, when Save changes is pressed, then only that is sent; given nothing changed, nothing
- [x] Given an address picked from the suggestions, then its place goes too; typed after the pick, then without it
- [x] Given the price or the notes are emptied, then they are cleared
- [x] Given no address, or a price that is not money, then the field says so and nothing is sent
- [x] Given the API refuses one of them, then its words show under the field
- [x] Given the person may not see the customer, then the address and notes are not on the form
- [x] Given a copy of `.env.example`, then the API's settings are read without a problem
- [x] Given someone else changes the job while the form is open, then only what this person changed is sent
- [x] Given a suggestion is picked on the phone, then its text and place are in the form at once; given the person types
      before the full address comes, then it does not write over them
