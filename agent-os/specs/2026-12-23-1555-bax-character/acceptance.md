# Acceptance: Bax, the product's character

## Component (B540)

- [x] Given a pose and a size, when `Mascot` renders, then it shows that picture, keeps its shape and is hidden from screen readers
- [x] Given `MascotPeek` around a card, when it renders at any size, then the cut under his body is on the card's top edge with no gap
- [ ] Given another `MASCOT_NAME`, when any text that names him shows, then it has the new name
- [x] Given both apps' code, when a test reads it, then no file outside `features/brand` names a mascot picture, and "Bax" is only
      in `MASCOT_NAME`
- [ ] Given a changed picture in the source folder, when the brand script runs, then both apps' files and the email's follow

## Phone (B541, B542, B548)

- [x] Given the app is opening, when it is ready, then the start screen goes away without waiting for Bax
- [x] Given no session, when Welcome opens, then he waves beside a phone that shows the app, covers none of its words, and Log in and Create account work as before
- [x] Given Get started is not finished, when Today opens, then he peeks over that card, and is gone once it is hidden
- [x] Given no job at all, when Jobs opens, then he sleeps above "Quiet. Too quiet." and New job (a tech who can't add jobs reads other words, no button)
- [x] Given no internet and nothing saved to show, when Jobs opens, then he is unplugged and Try again asks again
- [ ] Given a new offer, when the tech's Today opens, then he peeks over the first offer only
- [ ] Given setup is finished, when Ready opens, then he gives a thumbs up

## Closing a job (B543)

- [ ] Given the amounts are right, when Close job succeeds, then the split shows at once, he jumps once and laughs
- [ ] Given reduced motion is on, when the job closes, then a still Bax shows
- [ ] Given closing fails, when the error shows, then he does not cheer
- [ ] Given he is moving, when Next job is pressed, then it works right away

## Best month (B544)

- [ ] Given this month's pay is above `bestMonth`, when My month opens, then "Your best month yet" names the month passed
- [ ] Given it is not, or there is no earlier month, when My month opens, then he is not there

## Web, email and notices (B545, B546, B547)

- [x] Given the web log in, when it opens, then he waves beside a phone that shows the app, under a title on one line, beside the form (reset and create account too), and under 900 px the same picture is small beside the logo, with the fields and Log in in view without a scroll at 390 x 664
- [x] Given no jobs at all, when web Jobs opens, then he sleeps above New job (Bring in old jobs waits for an import on the web)
- [x] Given web Get started shows, when Today opens, then he peeks over that card, and is gone once it is hidden
- [x] Given pictures are off, when the invite email opens, then its text and Join the team still say everything
- [x] Given a new job, closed job or closed week notice, when it shows on Android, then his face is beside it (iPhone: B551); other notices have no face
- [x] Given a receipt, estimate or message to a customer, when it is made, then Bax is not in it
