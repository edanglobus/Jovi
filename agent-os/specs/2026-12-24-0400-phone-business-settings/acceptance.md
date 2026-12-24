# Acceptance: phone business settings (B476)

Each line becomes one test with the same words. Tests are written before code. Screens are checked by reading their files
(React Native can't render in vitest here); what they show and send is plain TypeScript.

## Me

- [ ] Given an owner of two businesses, then Me shows two rows, each with its initials, name and "Prices, tech pay, receipts", and each opens its own `/business/<id>`
- [ ] Given a tech, then no business row shows
- [ ] Given a person who manages one business and is a tech in another, then only the first has a row
- [ ] Given only `team.manage` in a business, then its row shows
- [ ] Given the names can't be read, then the rows say "Business 1" and "Business 2" and still open
- [ ] Given Me, then the loose Job types, Settle-up day and Team rows are gone, and the notification, account and help rows are still there

## The page

- [ ] Given an owner with everything set, then "What customers see" has Name and phone, Address and Google reviews; "Work and pay" Job types and prices, Tech share and Settle-up day; "People" Team and Invite a tech; "Region" Time zone; and the title is the business's name
- [ ] Given 5 job types, a default of 35%, Friday, 3 active techs and America/Chicago, then the values are "5", "35%", "Friday", "3 techs" and "Central"
- [ ] Given no address and no Google place, then both say "Not set"; given a place, then "On"
- [ ] Given a turned off tech and an owner who takes jobs, then Team does not count them; given no techs, then "No techs yet"
- [ ] Given a saved time zone outside the US list, then the row says its city
- [ ] Given each row, when pressed, then its own page opens for this business: Job types, Team and Invite a tech open the screens of today, Settle-up day its sheet
- [ ] Given one read fails, then only its rows say "Couldn't load", the others work, and Try again asks only what failed
- [ ] Given the phone is offline after a read, then the last values stay with a line that says so
- [ ] Given a read is refused after it worked, then the page says the owner manages this business and nothing read before shows, also when the next read is offline
- [ ] Given Team is opened from the page, then Back reads "Business" and goes back to it

## Every edit page

- [ ] Given a changed value, when Save is pressed, then one call sends only that field, every read is asked again and the page goes back
- [ ] Given a save, then only the reads it changes are asked again: the names, the share's pay, all for a time zone
- [ ] Given nothing changed, when Save is pressed, then nothing is sent and the page goes back
- [ ] Given a save on its way, when Save is pressed again, then only one is sent, and the fields are read-only
- [ ] Given no connection or another failure, then the page stays with the typed value and says so
- [ ] Given a save with no clear answer, when the old value is put back and Save is pressed, then the old value is sent
- [ ] Given the API answers 400 for a field, then its line shows under that field
- [ ] Given the API answers 403 or 404 to a save, then the page says the owner manages this business and the typed value is gone
- [ ] Given the API answers 403 or 404 to a save, then nothing this page and Team read before of this business stays in memory, also the team's names and phones
- [ ] Given reads on their way when a save is refused, then their late answers don't bring anything back
- [ ] Given a background read brings a new value, then the typed one does not change

## Name and phone

- [ ] Given a new name, when saved, then only `{ name }` is sent; given both changed, then `{ name, phone }` in one call
- [ ] Given an empty name or a wrong phone, when Save is pressed, then the line shows under its field and nothing is sent
- [ ] Given a saved phone, when it is emptied and saved, then `{ phone: null }` is sent

## Address

- [ ] Given all but the unit are filled, when Save is pressed, then the whole address is sent with country "US"
- [ ] Given a saved address in another country, when the street is changed, then that country is sent
- [ ] Given a blank street, city, state or ZIP, when Save is pressed, then each blank one has its line and nothing is sent
- [ ] Given the page, then it says customer emails need an address

## Google reviews

- [ ] Given 3 characters or more, when 300 ms pass, then one search is asked with this opening's session token and up to 5 places show, plus the picked one when it is not among them; below 3 characters none is asked and old places go
- [ ] Given a slow answer to an older text, then it does not show
- [ ] Given a place is picked and saved, then only `{ googlePlace }` is sent; given Remove and Save, then `{ googlePlace: null }`
- [ ] Given a saved place, when the page opens, then it is picked and nothing is searched
- [ ] Given the search finds nothing, answers 503 or answers 429, then its own line shows

## Tech share

- [ ] Given a default of 35%, when the page opens, then it shows 35%, and + gives 40%; given 37%, then + gives 42%; given 98%, then 100%; given 3% and −, then 0%
- [ ] Given 45%, then the example says parts $40, "Your tech, 45% of $260" $117 and "You keep" $143, the same as `exampleSplit`
- [ ] Given 33%, then $85.80 and $174.20; given 0% or 100%, then the bar has no part for the one who gets $0
- [ ] Given blank, "37.5", "-1" or "101" is typed, then the line asks for a whole number from 0 to 100, no example shows and Save sends nothing
- [ ] Given Carlos with his own 40%, then the page says he has a set share, 40%, and keeps it; given two or more, then all are named with their percent
- [ ] Given a tech with their own share equal to the default, then they are named too; given a turned off tech or an owner, then not
- [ ] Given every active tech has their own share, then the page says it counts for new invites only; given also an active owner who takes jobs on the default, then for new invites and jobs the owner does
- [ ] Given the page, then it says it counts from now on, closed jobs don't change, and jobs and job types with their own share keep it
- [ ] Given the team can't be read, then the page says techs with a set share keep it, and never that there are none
- [ ] Given 45%, when Save is pressed, then one `setBusinessSplit` with 45 is sent, no `setMemberPercent`, and the row says 45%
- [ ] Given a save of 45% with no clear answer, when 35% is typed again and Save is pressed, then 35 is sent

## Settle-up day and time zone

- [ ] Given the Settle-up day sheet, then its days, preview, words and save are as today, and the row shows the saved day
- [ ] Given the Settle-up day save is refused while the page is open, then the page says the owner manages this business and nothing read before shows; given the page was closed, then nothing is written
- [ ] Given the Time zone page, then the seven US zones show with the saved one picked; given a saved zone that is not one of them, then it is in the list too
- [ ] Given another zone is picked and saved, then only `{ timeZone }` is sent

## Kept

- [ ] Given Get started's first two steps, then they still open Job types and the invite sheet of that business
- [ ] Given Money, then its settle-up day is read as today, and shows the new day after a save
- [ ] Given Help's answer on inviting, then it says to go to Me, tap your business, then Invite a tech

## Permissions

- [ ] Given `team.manage` but not `business.manage`, then only Job types and prices, Team and Invite a tech show, and neither `getBusinessDetails` nor `getBusinessSplit` is asked
- [ ] Given `business.manage` but not `team.manage`, then Job types, Tech share, Team and Invite are not shown, and none of their reads is asked
- [ ] Given a link to a business the person can't manage (a tech, or business B of another owner), then nothing is asked and every page says the owner manages this business
- [ ] Given a link to an edit page without its permission, then nothing is asked and there is no Save
- [ ] Given two businesses, then every read and save names the one opened, never the other

## Size and text

- [ ] Given the new screens, then every word comes from `t()` and every color and space from tokens
- [ ] Given the app bundle, then this change adds at most 45,000 bytes (measured 44,656; autopilot default, was 25,000) and the cap is not raised

## Out of scope

- Part 2, own rows: the logo (B581); a job type's name, price, add and stop offering (B582)
- The rest of Me in the new look, and its "Your account" and "Your data" parts (B354)
- What other features hold of the business after a refused save (customers, jobs, money): each of their reads has its own refusal
- New looks for the Job types screen and the Settle-up day sheet; pages for one tech
- The web's switch to the shared rules (B583, after PRs 870 and 879)
- Clearing the address, address suggestions, a country field, the trade, billing, hours, tax
- Changing the share of techs who already joined (Edan, issue 771: they stay as they are)
