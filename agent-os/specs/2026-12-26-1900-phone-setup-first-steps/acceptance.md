# Acceptance: a new owner sets up a business on the phone, first steps (B473)

## Today

- [x] Given a new account with no business and no invite, then Today offers setup, and joining a team under it
- [x] Given a person who came from a tech invite, then setup is not offered while they are asked to join

## The page

- [x] Given a person who has a business, when a link opens setup, then Today opens

## Step 1, the trade

- [x] Given step 1, then every trade shows with its icon and none is picked; Continue with none says so
- [x] Given step 2 with a typed name, when the person goes back to the trade and on again, then the trade and the name are still there

## Step 2, the business

- [x] Given a blank name and a phone that is not a US one, then both fields say so and nothing is sent; typing takes the line away
- [x] Given what is typed, then the receipt shows it, with a job of the trade
- [x] Given a right form, then one business is made in the phone's time zone, its phone is saved, and Today opens
- [x] Given it is being made, then a second press sends nothing and Back does not leave
- [x] Given no connection, then it says so and keeps what was typed; the next try sends the same id
- [x] Given the answer was lost and the app started again, then the same id goes, so there is never a second business
- [x] Given the phone's storage can't be read, then nothing is sent and it says to try again
- [x] Given the business is made but its phone isn't saved, then it says so, Back goes to Today, and the next try makes no other
- [x] Given the id is someone else's, then the next try has a new one
- [x] Given an account with the most businesses it can have, then it says so

## Both apps

- [x] Given a checked form, then the business is made with its trade, the session refreshed, and only then its phone saved
- [x] Given the web's setup, then its tests pass unchanged

## Out of scope

- Steps 3, 4, 5 and Ready as pages, and the logo (the second PR of B473)
- A second business for someone who has one (B431)
