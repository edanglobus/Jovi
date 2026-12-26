# Acceptance: an owner has no split, the rest (B710), and refused jobs go on the phone (B713)

Olive is an owner who takes jobs; Dani is a tech. "Refused" is a 403 or a 404.

## Phone: Owner job, Tech share (B710)

- [x] Given an open job Olive has, when Owner job shows, then Tech share reads "No split, the owner does it" with no percent and
      doesn't open, also when a percent is saved on the job
- [x] Given that job goes to Dani, when it is read again, then his percent is back and the row opens
- [x] Given the sheet is open and the job goes to Olive, when it is read again, then the sheet is gone, and stays shut when Dani gets it
- [x] Given the preview says 0% and the team is still being read, then the row has no percent and doesn't open; given that read
      fails, then as today
- [x] Given a percent above 0, or a job with no tech, then the team is not asked and the row is as today; given Dani at 0%, then his
      percent shows and the row opens

## Phone: Settings (B710)

- [x] Given the Tech share page, then it says "When an owner does the job, there is no split.", also when the team can't be read
- [x] Given every tech has a set share and Olive is on the default, then it says new invites only, never "jobs the owner does"
- [x] Given Olive at 35% and Dani at 35%, when a job type's share sheet opens, then "Each tech's own share" reads "Dani 35%";
      given four techs and Olive, then three names and "+1 more"

## Web: New job (B710)

- [x] Given Olive picks "Me", or picks another owner, then the line reads "No split, the owner does it" and no percent
- [x] Given Dani is picked, or a person who takes the job is not an owner, then "Tech share 35% (business default)" as today
- [x] Given Olive goes back to All free techs or Decide later, then today's line is back and the team is not asked for it
- [x] Given the team is still being read, then there is no line; given that read fails, then as today

## Help (B710)

- [x] Given "How is the money split worked out?" on the phone and the web, then both have the same words and end with "When an owner
      does the job, there is no split: all of it goes to the business."

## Phone: a refused job (B713)

- [x] Given Owner job shows, when its job is read again and refused, then the customer, price, Assign, Close job and Edit job are
      gone and "This job couldn't load" shows with Try again
- [x] Given Owner job shows, when its tech share is refused, then the same
- [x] Given Past job shows, when its job is read again and refused, then the customer's job, money, photo, invoice and receipt are gone and
      its "couldn't load" card shows with Try again
- [x] Given Past job shows, when only its money is refused, then the amounts are gone and the Money card says it didn't load; the rest stays
- [x] Given a refusal, when the next read fails with a 500 or offline, then nothing comes back
- [x] Given a refusal, when Try again works, then the job shows again, and an open Tech share sheet or photo doesn't
- [x] Given Edit job is open, when the job is refused, then its form is gone and the card shows
- [x] Given a read again that fails with a 500 or offline, not a refusal, then the job stays on the screen as today

## Permissions

- [x] Given New job without `team.manage`, then there is no share line and the team is not asked
- [x] Given Olive owns business A and is a tech in B, when B's Owner job or New job shows her, then the percent shows as any tech's

## Out of scope

- **Past job's money of an owner's job** ("Olive's share (0%)", "$0"): a closed job is a record, as in B690
- **The open Close page** keeps the number and tech it opened with (B535), so typed money is not lost. It has no customer or
  price, and the API refuses the close
- **A refused press** (Save share, Send receipt) keeps its words today; only reads change
- **Who should take it?** never keeps its read after it closes; other phone screens are not in this row
- Any change to the API, the split, saved percents or closed jobs
