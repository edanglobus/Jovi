# Acceptance: web setup, steps 1 to 3 (B322)

Each line becomes one test with the same words. "Continue" is the page's button.

## Step 1, trade

- [x] Given a new owner with no business, when any page opens, then the seven trades show in pack order with "Step 1 of 4", and no Back or Finish later
- [x] Given no pick, when Continue is pressed, then "Pick the work you do most." shows and the step stays
- [x] Given a pick, when Continue is pressed, then step 2 opens with the trade and a UUIDv7 id in the address, and no API call is made
- [x] Given a trade is picked, then the preview shows that trade's first seven job types; before a pick it shows none; for Something else it says you add your own
- [x] Given the tiles, when the arrow keys are pressed, then the pick moves, as in any radio group

## Step 2, business

- [x] Given a name and phone, when typed, then the receipt preview shows them, with initials until there is a logo
- [x] Given an empty name or a bad phone, when Continue is pressed, then the line shows under each field and nothing is sent
- [x] Given good fields, when Continue is pressed, then `createBusiness` gets the id, name, browser zone, the picked trade and 35%, then the session is refreshed, then the phone is saved, then step 3 opens for that business
- [x] Given Back is pressed, when Continue brings step 2 again, then the name, phone and picked logo are still there
- [x] Given a failed save, when Continue is pressed again, then the same id is sent and one business exists, not two
- [x] Given a failed save, when the page is reloaded and Continue is pressed, then the same id is sent
- [x] Given the answer of `createBusiness` was lost, when the owner goes back (Back or the browser's back button), reloads and goes on, then the same id is sent and one business exists, not two
- [x] Given the business was saved with another name on an earlier try, when Continue is pressed, then the typed name is sent with the phone
- [x] Given `business_limit_reached`, then its line shows; given `business_id_taken`, then the retry line shows and the next try has a new id
- [x] Given the business was made and the phone failed, then the page stays with no Back, and the browser's back button does not show the trades
- [x] Given a save is running, when Continue is pressed again, then no second call is made
- [x] Given a step 2 link with no trade or an unknown one, then step 1 shows

## Logo

- [x] Given a PNG is picked, then it shows on the form and the receipt and nothing is sent; when Continue is pressed, then it is sent after the phone
- [x] Given a wrong type or a file over 2 MB, then its line shows at once and Continue sends no logo
- [x] Given a logo that fails or takes over 20 seconds, then step 3 opens and says it can be added in Settings
- [x] Given the logo's last call takes too long or its answer is lost, then step 3 says it may not be saved
- [x] Given a picked logo, when Remove is pressed, then the initials are back and no logo is sent
- [x] Given the session becomes someone else's during the PUT, then the logo is never finished in their name

## Step 2 with a saved business

- [x] Given step 3, when Back is pressed, then step 2 shows the saved name, phone and logo, with Finish later and no Back
- [x] Given nothing changed, when Continue is pressed, then nothing is sent and step 3 opens; given a new name, then only the name is sent
- [x] Given rows typed in step 3, when the owner goes Back and presses Finish later, then the saved rows show when step 3 opens again
- [x] Given the saved business can't be read, then the error state with Try again shows, never empty fields

## Another trade after the business exists

- [x] Given the answer of `createBusiness` was lost, when the owner goes Back, picks Plumbing and presses Continue, then the same id is sent, and step 3 shows the job types the API answered with "Your business was already saved with the Locksmith job list."
- [x] Given the first pick was Something else, when Plumbing is sent on the retry, then step 3 shows the plumbing job types and no such line

## Step 3, jobs and prices

- [x] Given a business, then its live job types show ticked, in order, with their prices, "Step 3 of 4", and no sidebar or tech share
- [x] Given a job type is unticked, when Continue is pressed, then it is archived after every price and new row is saved, and New job no longer offers it
- [x] Given no prices, then Continue works; given from above to, then the line shows and nothing is sent
- [x] Given an unticked row with a bad price, when Continue is pressed, then the row is not checked and only archived; when ticked again before that, then its typed prices are back
- [x] Given "$120" and "$250" typed, when Continue is pressed, then that type is saved with 12000 and 25000 cents and only the fields that changed
- [x] Given Add your own, then a ticked row with a focused name field shows; when Continue is pressed, then it is added once, also after a retry
- [x] Given an added row that was saved but its answer got lost, when it is unticked or emptied and Continue is pressed, then it is archived; a new row with its name stays
- [x] Given Something else, then the list opens with one empty row
- [x] Given no ticked row with a name, when Continue is pressed, then "Pick at least one job type." shows and nothing is sent
- [x] Given the third call fails, when Continue is pressed again, then only what is not saved yet is sent, and archived rows are gone from the list
- [x] Given a name that is taken, then the line shows on that row and typed values stay
- [x] Given a job type changed somewhere else, when Continue answers 404, then the list is read again with a line that says so
- [x] Given rows are typed, when the owner goes Back and on again, then they are still there; after a reload the saved ones show
- [x] Given ticks and prices change, then the preview's chips and "You usually charge" line follow; a wrong price shows no such line
- [x] Given a reload on step 3, then step 3 shows the same business
- [x] Given loading or a failed read, then the loading or error state shows and Continue is off

## Leaving step 3

- [x] Given everything is saved, when Continue is pressed, then `confirmGetStartedSetup` is sent last and `/setup/invite` opens for the same business
- [x] Given nothing changed, when Continue is pressed, then only the confirm is sent; given it fails or takes over 5 seconds, then the invite still opens
- [x] Given a job type that fails to save, then no confirm is sent and the step stays
- [x] Given Finish later, then Today opens with the Get started card and no write is sent
- [x] Given the invite card, then it says "Step 4 of 4"

## Look and size

- [x] Given a page under 900 px, then the preview is hidden and nothing scrolls sideways (also at 390 px)
- [x] Given a screen reader, then the preview is skipped, and the step, ticks and price fields have names ("Drain cleaning, from")
- [x] Given a build, then steps 1 and 2 and their hooks are not in the entry, nor a trade pack or `JobTypeIcon`. The size is the CI budget check's (350,000 bytes)
- [x] Given setup's file can't load, then the page's error view with Try again shows, not a blank page
- [x] Given the setup pages, then every word comes from `t()` and every color from a token
- [x] Given the parts moved to `features/ui`, then Settings' Business and Job types tests pass with no change but imports

## Permissions

- [x] Given a person with a business, when they open `/setup`, or step 2 or 3 with a business the token does not hold, then Today shows and no call is made
- [x] Given `business.manage` in A and B and `businessId=B`, when steps 2 and 3 save, then only B is read and written
- [x] Given a member without `business.manage`, when step 2 or 3 opens, then Today (or "use the phone app" for a tech) shows and no call is made
- [x] Given a signed out person, when a setup address opens, then log in shows
- [x] Given the session ends in setup, then nothing typed is left for the next person
- [x] Given the person changes during `createBusiness`, then no later step is sent and the next person starts at step 1
- [x] Given the last person's step 2 address, when the next person opens it and saves, then nothing typed shows, and they get a business of their own with a new id

## Out of scope

- Techs or alone, the share, the new invite step and Ready (B472); the phone (B473)
- API and database changes; the trade shown or changed after the business exists
- Renaming a pack's job type or setting its tech share in setup (Settings, B475)
