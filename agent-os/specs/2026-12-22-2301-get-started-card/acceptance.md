# Acceptance: Get started card, web and phone (B330)

Each line becomes one test with the same words. "The card" is the web and the phone card unless named.

## The card

- [ ] Given `show` is true with 2 steps done, when Today opens, then the card says "Get started" and "2 of 5 done", the progress bar is at 2 of 5, and the 5 steps are in the API's order
- [ ] Given the first job is not created, then the line says "about 5 minutes"; given it is, then it does not
- [ ] Given a done step, then it is marked done (web: "Done"; phone: struck through, read aloud as done) and opens nothing
- [ ] Given open steps, then only the first has Start, and its name also says the step; the later ones open too
- [ ] Given steps done out of order (a job but no invite), then Start is on the first open one
- [ ] Given `show` is false (hidden or all done), then there is no card and no gap
- [ ] Given a wide web window, then the 5 steps are side by side; given 390 px, then they wrap with nothing cut off

## Each step opens its screen

- [ ] Given the web, when job types or invite is pressed, then `/setup/job-types` or `/setup/invite` opens with this business's id
- [ ] Given the web, when create a job is pressed, then the New job drawer opens
- [ ] Given the web, when close a job or settle up is pressed, then `/jobs` or `/money` opens
- [ ] Given the phone, when each step is pressed, then `/job-types/<id>`, `/team/invite/<id>`, New job for this business, the Jobs tab or the Money tab opens

## Loading and failure

- [ ] Given the checklist is loading, then the board shows as usual and nothing stands in the card's place
- [ ] Given the first checklist read fails, then the board shows as usual, with no card and no error text
- [ ] Given a card on screen, when a later read fails, then the card stays as it was
- [ ] Given the board is loading or failed on the web, then its own state shows, without the card

## Hide

- [ ] Given the card, when Hide is pressed, then `hideGetStarted` is sent for that business and the card goes on success
- [ ] Given Hide is on its way, when it is pressed again, then nothing more is sent
- [ ] Given Hide fails or the person is offline, then the card stays, says "Couldn't hide this. Try again.", Hide works again, and nothing is sent later on its own
- [ ] Given a read that started before Hide, when it answers after, then the card does not come back

## Refresh

- [ ] Given the web, when a job is created or a job change comes in, then the checklist is read again and the step shows as done
- [ ] Given the owner comes back from a step's screen (or, on the phone, the app comes to the front), then the checklist is read again
- [ ] Given the card stays on screen, then it is read every 60 s, never while the tab is hidden, Today is not in front or the app is in the back
- [ ] Given the last open step gets done, when the checklist is read, then the card goes
- [ ] Given `show` is false, then it is not asked again during that visit

## New owner home (web)

- [ ] Given no job at all and the card shows, then under it is "Nothing scheduled today" with New job, and the header line ends "Let's set up your business."
- [ ] Given no job at all and no card, then "No jobs yet" and "Create your first job" show, as before

## Permissions

- [ ] Given a person without `business.manage` in the business, a tech too, then the checklist is not asked and no card shows
- [ ] Given a step whose permission the person lacks, then the step shows without a button or link
- [ ] Given the New job drawer or Money works in another business on the web, then that step has no button or link
- [ ] Given a 403 or 404 on a read or on Hide, then the card goes and is not asked again during that visit
- [ ] Given the web's business changes from A to B, then nothing of A's card shows on B, and A's late read or Hide answer changes only A
- [ ] Given the phone with two businesses, then each has its own card over its own board, and hiding one keeps the other

## Out of scope

- Show again after Hide, Hide per person, counting a look without a save (#625)
- The phone's v4 Today and its "Nothing on today" card (B352), other empty lists (B331)
- A name in the greeting (issue 641), closing a tech's job from the web (B346 question)
- The card in the phone's Calendar view; a tech's own first steps (F18)
