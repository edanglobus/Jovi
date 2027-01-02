# Acceptance

## Counts on Today (B996)

- [x] Given a business of one with no job waiting, when Today shows on the phone or in a phone's window, then "Not taken" is still the first count, at 0
- [x] Given a job that waits to be taken, then it counts 1 and a press shows only that job

## Swiping a job a tech has (B996, picture 57)

- [x] Given an open job of a tech with a phone saved, when it is swiped on Today or Jobs, then the buttons are "Call Dana" and "Change tech"
- [x] Given that tech has no phone saved, then the first button calls the customer, as before
- [x] Given a job with no tech, the person's own job or a done one, then it calls the customer
- [x] Given someone without the right to the tech's number, then it calls the customer, when they may see customers

## New job: a field each (B998)

- [x] Given New job opens, then Phone, Name and Address are fields of their own, and the latest customers are one press away
- [x] Given a part of a number or a name, then who fits shows under the fields (on the web in the field's own list), New customer first
- [x] Given New customer is pressed, then the list goes, what was typed stays in its field, and the keyboard goes on to what is still to be said
- [x] Given a street is typed first, then who lives there can be picked, beside the address suggestions
- [x] Given a saved customer is picked, then the card says who they are, with Change, and then Someone else
- [x] Given a number nobody has, then the fields stay as they are and nothing typed is lost

## A live dot on Today (B999, picture 58)

- [x] Given the owner's Today, when a job is on the way or arrived, then a green dot stands right after the customer's name, on the phone and the web, and a screen reader says "Live now"
- [x] Given any other step, also done, or a tech's own Today, or the Jobs list, then there is no dot
- [x] Given reduced motion, then the dot is there and stands still

## Addresses in two languages (B996)

- [x] Given an address that starts in Hebrew but is mostly Latin, then its parts stand in the order they were written, in every row and on the job's page on the phone

## New job on one page (B1000, picture 69, try page approved 2027-01-02)

- [x] Given New job opens, then who, what, when and who goes all show, Phone is lit as the place to start, and the latest customers are a row of names to press
- [ ] Given a part of a number, name or street, then who fits shows in a list over the page right under that field, New customer first, and nothing under it moves
- [x] Given a customer is picked, then one card says who they are and what they had before
- [x] Given something is missing, then the one button says what ("Next: address") and a press goes there
- [x] Given who goes, then each tech says if they are free at the picked time, several can be picked, and Everyone free, You and Later are there too
- [x] Given Price, Note or More is pressed, then it opens in its place; what was typed shows
- [x] Given a job type, a name or a time, then a line over the button says the job back
- [x] Given the web, then the same parts stand beside the team's day, with the first free time under each name, and the new job shows in the day of who was picked: an outline until nothing is missing
- [x] Given the web, when an empty hour of someone's day is pressed, then they and that half hour are picked; an hour that is over is now
- [x] Given the web, when a part opens, then the panel keeps its size

## The phone's bar and More (B997, try page approved 2027-01-02)

- [x] Given someone who may see the calendar, then the bar is Today, Jobs, Calendar and More with the round New job button; given a tech, then Schedule stands in place of Calendar
- [x] Given More is pressed, then a short list opens over the page: who is logged in, Money first, then every section the person may open, Settings and Help
- [x] Given jobs wait to be paid or settled, then More has a small sign
- [x] Given Money, Settings, Calendar or My schedule, then the bar stays under it (More is on for the ones not on the bar) and there is no Back; any other page opened from the list goes Back to the page under it
- [x] Given Today, then it has no Taking jobs switch and no My schedule row: the switch is in Settings, the schedule on the bar or in More. While someone takes no jobs, one row on Today says so and opens Settings
- [x] Given the calendar, then the bar's New job is the only button for it; a press on an empty hour still starts a job there

## A count of 0 on Today (B1003)

- [x] Given a count of 0 is pressed, then the small card with the mascot says what comes there and when, in place of
      a thin line: phone, and the web in a phone's window (on a wide web page a step with no job has no press)
- [x] Given nothing is ahead and a count of 0 is pressed, then its card takes the quiet card's place, so the mascot
      is there once, and the picture behind the page doesn't have him either
- [x] Given the blue card grows after it was drawn, then its blue fills all of it, with no hard line

## Booked and tax on Today (B1004)

- [x] Given today's jobs, then Booked counts only those not finished yet; a closed one is in Paid so far once it is paid
- [x] Given tax, then Booked and Paid so far are with tax, one number each; Left for you is before tax, as tax is no one's income
- [x] Given the web, then the blue card says the same
- [x] Given tax, then the amount before it is not shown on Today (pictures 70 to 72 were turned down; Edan, 2027-01-02:
      "leave the tax thing")
- [x] Given tax, when "Left for you" (Today) or "You kept" (Insights) is pressed, then it is the amount with the tax and its
      name says "with tax"; a second press goes back. Nothing to press with no tax. Without the part a tech gets of it.
      The graph and the shares stay before tax (Edan: "just make the ability to see the profit including the tax also")
- [x] Given $10,000 or more, then the phone's low card leaves the cents out, so each amount stays on one line
