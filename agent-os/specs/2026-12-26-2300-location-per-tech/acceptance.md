# Acceptance: location per tech, and closing without Arrived (B802 to B804)

## Database (`supabase/tests/location_per_tech.sql`, `owner_close_early.sql`)

- [x] Given a new member, then location is off; when the owner turns it on, then the team list and the tech's own list say on
- [x] Given location is off, when the tech moves a job with a point, then the job moves and no point is saved; on: it is saved
- [x] Given the owner turns it off again, then the next point is not saved
- [x] Given a tech, or an owner of another business, when they change the switch, then refused; a person of another business: not found
- [x] Given a tech's own accepted or on the way job, when they close it or ask for the preview, then it works, with one ledger move and no made up step
- [x] Given that close, then the review request is planned; given an owner's early close, then none
- [x] Given an accepted job whose customer has an email, then the tech's view says they will be told; no email, unsubscribed, not accepted, or added by the tech: no

## API

- [x] Given `team.manage`, when the switch is sent, then the answer has it; without it 403; not on the team 404

## Phone

- [x] Given location is off for the tech, when On my way is tapped, then no page shows, nothing is read and no point is sent
- [x] Given it is on and never answered, when On my way is tapped, then the page shows, also when the phone allowed location before
- [x] Given Continue, then the move has a point and the page does not show again
- [x] Given Don't share, then the move has no point and the page does not show again
- [x] Given the phone refuses, when Continue without is tapped, then it counts as no
- [x] Given two businesses, then an answer to one is not an answer to the other
- [x] Given the note can't be read, then nothing is asked, read or sent
- [x] Given the page from Me, when the answer can't be saved, then it says so and an old yes no longer counts
- [x] Given location is off, then an offer shows no miles and nothing is read
- [x] Given Me, then a row shows for each business that has it on, with Shared or Not shared, and opens the page to change it
- [x] Given a tech's page, then the owner's switch is saved with Save
- [x] Given an accepted or on the way job, then Close job shows under it for who may close; at Arrived it is the main button
- [x] Given a customer who will be told, then the accepted job says so; else nothing

## Web

- [x] Given a tech's panel, then the owner turns location on and off there, and a refusal hides the team as for the notes
- [x] Given the Privacy page, then it says location is off until the business turns it on for a tech
