# Acceptance: web setup, steps 4 and 5 and Ready (B472)

Each line becomes one test with the same words. "Continue" is the page's button.

## Step 4, techs or alone

- [ ] Given step 3 is saved, when Continue is pressed, then step 4 opens for the same business and no confirm is sent yet
- [ ] Given a new business, then "I have techs" is picked, the share is 35%, "Step 4 of 5" shows, and there is no sidebar
- [ ] Given a share, then the example is the same as the split rule gives (0, 35, 45 and 100%)
- [ ] Given − or + is pressed, then the share moves by 5 and stays within 0 and 100; given 50% is pressed, then it is 50
- [ ] Given a share of 45%, when Continue is pressed, then the business default is 45%, then the setup is confirmed, then step 5 opens
- [ ] Given nothing changed, when Continue is pressed, then the shown share is sent and confirmed
- [ ] Given an empty share, 101, 12.5 or words, when Continue is pressed, then the line shows and nothing is sent
- [ ] Given "I work alone", then the share is hidden and the example has no tech line; when Continue is pressed, then no share is sent, the setup is confirmed, step 5 is skipped and Ready opens
- [ ] Given the share fails to save, then the line shows, what was typed stays, no confirm is sent; when Continue is pressed again, then it is sent again
- [ ] Given the confirm fails or takes over 5 seconds, then step 5 still opens
- [ ] Given a save is running, when Continue is pressed again, then no second call is made
- [ ] Given a typed share or "I work alone", when the owner goes Back to step 3 and on again, then it is still there
- [ ] Given a saved share of 45%, when step 4 opens or is reloaded, then it shows 45%
- [ ] Given the share can't be read, then the error state with Try again shows and Continue is off
- [ ] Given Finish later on step 4, then Today opens with the Get started card and nothing is sent

## Step 5, the invite

- [ ] Given step 5, then it shows "Invite your first tech", "Step 5 of 5", the shared form, Back and Skip for now
- [ ] Given Skip for now, then Ready opens for the same business, no invite is sent and no Invited row shows
- [ ] Given an invite was sent, then the link's ways show with Continue, and no Skip or Back; when Continue is pressed, then Ready shows the person's name
- [ ] Given a name and a contact are typed, when the owner goes Back and on again, then they are still there
- [ ] Given a typed name, then the picture says "This is the message Luis gets." with the message; with no name "your tech"; also after the send it never holds the link

## Ready

- [ ] Given setup is done with techs, then Ready shows the name, job types with how many have prices, tech share and settle-up day, and greets the owner by first name
- [ ] Given a trade was picked in this visit, then Ready shows it; given an earlier try saved another trade, then it shows the saved one; after a reload there is no Trade row
- [ ] Given "I work alone", then Ready has no Tech share and no Invited row, also after a reload
- [ ] Given the settle-up day is Friday, then it says "our suggestion"; given another day, then only the day
- [ ] Given Ready, then each Edit opens the right row in Settings
- [ ] Given Settings shows another business than this one, then Ready has no Edit
- [ ] Given an expired invite only, then no Invited row
- [ ] Given a read fails, then the error state with Try again shows and Go to Today still works
- [ ] Given the owner has no name saved, then the title is "You're ready."
- [ ] Given Create your first job, then New job opens for this business; when it is closed, then Today shows
- [ ] Given no `job.create` in this business, then Create your first job is not there
- [ ] Given Go to Today, then Today opens and nothing is sent

## Settings

- [ ] Given `/settings?edit=share`, `name` or `settleUp`, then only that row is open; given an unknown name, then none is

## Look

- [ ] Given a page under 900 px, then the pictures of steps 4, 5 and Ready are not on the page
- [ ] Given a screen reader, then the pictures are skipped, and the two choices, the share, − and + and each Edit have names ("Edit Tech share")
- [ ] Given the three pages, then every word comes from `t()` and every color from a token

## Permissions

- [ ] Given a business the token does not hold, or no `business.manage` or no `team.manage` there, when step 4 or Ready opens, then Today shows and no setup call is made
- [ ] Given A and B and `businessId=B`, when step 4 saves and Ready opens, then only B is read and written
- [ ] Given a signed out person, when step 4 or Ready opens, then log in shows
- [ ] Given the person changes while the share is saved, then no confirm is sent in the next person's name
- [ ] Given the session ends in steps 4 or 5, then nothing typed is left for the next person

## Out of scope

- API and database changes: the trade on the business, "works alone" as a saved answer
- The invite form itself (B479), the phone (B473), Get started's steps for an owner who works alone
