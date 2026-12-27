# Acceptance: New job in any order (B858, B859)

(phone) and (web) mark lines for one app; the others are for both. Cases Edan asked for:
"Think about qa of having alot of tech and different edge cases".

## Customer

- [ ] Given customers, when New job opens, then the last five show as chips; given none, or no `customer.view`, then there is no such row and nothing is asked
- [ ] Given a pressed chip, then phone, name and address are filled in; pressed again, then all three are empty
- [ ] Given another chip, then the first customer's name and address go, and an address typed by hand stays
- [ ] Given 4 digits or 2 letters, then up to 4 customers show, and with 6 found "2 more. Keep typing to find them."; given 3 digits or 1 letter, then nothing is asked
- [ ] Given digits and a name, then only customers that fit both show
- [ ] Given a full number, then no matches show
- [ ] Given a known customer, then the Name label says their past jobs; given a full number nobody has, "new customer"
- [ ] Given a customer with several addresses, then none is filled in and they all show to pick from
- [ ] Given an address with a number and nobody picked, then the customer who lives there shows; a press picks them and keeps the address

## Job type and the rest

- [ ] Given a picked type, when it is pressed again, then none is picked
- [ ] Given More, then every type shows with its price range, and a press picks it and closes the list (phone)
- [ ] Given a price or a note, then it shows without opening the last part, and is sent

## Who gets it

- [ ] Given techs, then free ones are first, then busy, then off, each with a status
- [ ] Given one press, then "Assign to Mike" and `assignJob`; given two, then "Send to Mike and Dani" and `sendOffers` with exactly those ids; given the last one off again, then Everyone free
- [ ] Given a tech who takes no offers, when pressed, then they are alone; when another is pressed after, then they go
- [ ] Given one tech who is free, then they are picked from the start; given that tech is busy, then nobody is
- [ ] Given no tech but the caller, then the caller is picked; without `job.accept`, Decide later
- [ ] Given nobody free, then the button asks who gets it and no job is made; given Decide later, then it is
- [ ] Given 5 techs, then all show; given 25, then 3, up to 3 more that are picked, and "All 25 techs"
- [ ] Given the list of all techs, then it is in Free, Busy and Off, and the search finds part of a name
- [ ] Given two techs called Chris, then the button says "Chris W." and "Chris B."
- [ ] Given 50 picked, when one more is pressed, then nothing changes and it says so
- [ ] Given a picked tech who left the business, then they are not picked any more
- [ ] Given a picked tech who is busy at the new time, then they stay and the band says "Mike is busy then"
- [ ] Given a draft from before with Pick a few techs, then it opens as Everyone free

## The button

- [ ] Given an empty form, then the button says what is missing in the order phone, address, job, its questions, time, who
- [ ] Given nothing is missing, then it says what it does, and one press sends once
- [ ] Given the send had no answer, then everything typed is still there

## Finish later (phone)

- [ ] Given something typed, when Finish later is pressed, then Today shows the job under Not finished with what it still needs, and New job opens empty
- [ ] Given two that wait, when one is opened, then it is back as it was and the other still waits
- [ ] Given Close with something typed, then it asks; Throw it away leaves nothing; given an empty form, then it just closes
- [ ] Given sign out, another person, 24 hours or a deleted account, then none of them is left on the phone
- [ ] Given the job is made, then it is gone from Not finished
