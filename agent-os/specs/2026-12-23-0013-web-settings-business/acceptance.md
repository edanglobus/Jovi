# Acceptance: web Settings, Business (B474)

Each line becomes one test with the same words. Tests are written before code.

## Rows

- [ ] Given a business with everything set, when `/settings` opens, then "What customers see" shows Logo, Name, Phone, Address and Google reviews, "Techs and pay" shows Tech share, Settle-up day and Team, and "Region" shows Time zone, each with its saved value
- [ ] Given no phone, address or Google place, when the page shows, then each says "Not set" with Add in place of Edit
- [ ] Given time zone America/Chicago, then the row says "Central Time, Chicago"
- [ ] Given 3 active techs, 1 turned off tech and 1 pending invite, then Team says "3 techs, 1 invite waiting" and Open Team links to `/team`; given none, then it says "No techs yet"
- [ ] Given an expired invite, then Team does not count it
- [ ] Given Techs and pay, then its line says the rules count for jobs closed from now on
- [ ] Given the details are loading, then a loading state shows; given they fail, then Try again reads them again
- [ ] Given the share or team read fails, then only its row says it couldn't load, with Try again, and the other rows work

## Edit in place

- [ ] Given Edit on Name, then only that row opens, its field has the saved value and the focus
- [ ] Given a changed name, when Save is pressed, then one PATCH sends only `{ name }`, the row closes and shows the new name, and focus is back on its Edit
- [ ] Given a changed value, when Cancel or Escape is pressed, then nothing is sent and the saved value shows, also when opened again
- [ ] Given nothing changed, when Save is pressed, then nothing is sent and the row closes
- [ ] Given an open row with changes, when another Edit is pressed, then the typed value stays, the other row does not open and "Save or cancel this first." shows
- [ ] Given "Save or cancel this first." shows, when the typed value is back to the saved one, then the line goes and another Edit opens
- [ ] Given a save on its way, then the open row's fields are read-only; given it fails, then they can be changed again
- [ ] Given an open row with no changes, when another Edit is pressed, then the first closes and the other opens
- [ ] Given a save on its way, when Save is pressed again, then only one is sent
- [ ] Given an empty name, when Save is pressed, then the line shows under the field and nothing is sent
- [ ] Given the API answers 400 for the open field, then its line shows under the field and the row stays open with the typed value
- [ ] Given a save fails or there is no connection, then the row stays open with the typed value and says so
- [ ] Given a saved phone, when it is emptied and saved, then `{ phone: null }` is sent and the row says "Not set"
- [ ] Given a saved name, then the reads on screen are asked again (the sidebar shows the new name)

## Address

- [ ] Given no address, when Add is pressed, then Street, Unit, City, State and ZIP show, with the line that customer emails need it
- [ ] Given all but the unit are filled, when Save is pressed, then the whole address is sent with country "US" and the row shows it on one line
- [ ] Given a saved address in another country, when the street is changed, then that country is sent, not "US"
- [ ] Given a blank street, city, state or ZIP, when Save is pressed, then each blank one has its line and nothing is sent

## Kept from the drawer

- [ ] Given no logo, then the initials and Upload show; given a logo, then the image, its file name and size, Replace and Remove show
- [ ] Given a PNG or JPG under 2 MB is picked or dropped on the row, then it uploads at once with no Save, and the row and the preview show it
- [ ] Given a wrong type or too big file, then the red line names the file and nothing is sent
- [ ] Given Remove, then the logo is removed at once and the initials show; given it fails, then the row says so and the logo stays
- [ ] Given a logo upload while another row is open, then the typed value of that row stays
- [ ] Given the Google row is open and 3 characters or more are typed, when 300 ms pass, then up to 5 places show as radio cards; below 3 characters the cards and any error go away
- [ ] Given text in the search and nothing picked, when another Edit is pressed, then the row stays open with the text, as with any change
- [ ] Given a picked place, when Save is pressed, then only `{ googlePlace }` is sent; given Remove and Save, then `{ googlePlace: null }`
- [ ] Given a saved place, when the row opens, then it is picked and nothing is searched
- [ ] Given the search answers 503 or 429, then its line shows and Cancel still works
- [ ] Given Settle-up day is open, then the days are Monday to Sunday with Default on Friday, and a picked day shows its next date and "You still close each settle-up yourself." before Save
- [ ] Given Monday is picked, when Save is pressed, then only `{ settleUpWeekday: 1 }` is sent
- [ ] Given the page, then no "Business details" button or drawer is left

## Time zone

- [ ] Given Edit, then the seven US zones show with the saved one picked; given a saved zone that is not one of them, then it is in the list too
- [ ] Given another zone is picked, when Save is pressed, then only `{ timeZone }` is sent and the settle-up date shown is the API's new one

## Tech share

- [ ] Given a default of 35% and Carlos with his own 40%, then the row says "35% of each job, after parts" and "Carlos has a set share, 40%"
- [ ] Given two or more techs with their own share, then the row says how many; given none, then no such line
- [ ] Given the row is open at 45% over a saved 35%, then it says "Your tech gets $117, you keep $143. Today it is $91 and $169."
- [ ] Given the row is open, then it says "Counts for jobs closed from now on" and names every active tech with their own share and percent, also one whose share equals the default
- [ ] Given a turned off tech or an owner with a percent, then they are not named
- [ ] Given a tech with no name, then their phone shows, else "A tech"
- [ ] Given every active tech has their own share, then the open row says it counts for new invites, and for jobs the owner does when an active owner takes jobs on the default; else for new invites only
- [ ] Given the row is open, then it says jobs and job types with their own share keep it
- [ ] Given the team read failed, then the open row says techs with a set share keep it, and never that there are none
- [ ] Given 37%, when + is pressed, then 42%; given 98%, then 100%; given 3% and −, then 0%
- [ ] Given blank, "37.5", "-1" or "101" is typed, then the line asks for a whole number from 0 to 100, no example shows and Save sends nothing
- [ ] Given 45%, when Save is pressed, then one `setBusinessSplit` with 45 is sent, no `setMemberPercent`, and the row says 45%
- [ ] Given the share save fails, then the row stays open with 45% and still says today's share is 35%

## Shared split rule

- [ ] Given every case `splitJob` had in the API, when run from `@jovi/shared`, then the answers are the same
- [ ] Given `exampleSplit`, then 35% is $91 and $169, 45% is $117 and $143, 0% is $0 and $260, 100% is $260 and $0, and 33% is $85.80 and $174.20
- [ ] Given any whole percent, then the two example shares add up to $260

## Preview

- [ ] Given the page, then "How it looks to a customer" shows the logo or initials, name, phone and an example job of $300, hidden from screen readers
- [ ] Given a name or phone is typed, then the preview shows it before Save; given Cancel, then the saved one is back
- [ ] Given a window under 900 px, then the preview is hidden and nothing scrolls sideways

## Permissions

- [ ] Given a person without `business.manage`, then the Business tab is not shown on My account and Help, `/settings` opens My account, and no business is read
- [ ] Given `business.manage` but not `team.manage`, then Tech share and Team are not shown or read, and Settle-up day works
- [ ] Given `team.manage` only in another business, then Tech share and Team are not shown
- [ ] Given two businesses, then every read and save names the one shown, never the other

## Out of scope

- Job types tab (B475), Notifications tab, and the header's v4 look (B348)
- Team page changes, setup (B322, B472), links from Ready that open a row (B472), phone (B476)
- Clearing the address, address suggestions, and a country field
- Time zones outside the list, except the saved one. The picture's "Dallas" is not in the API; the zone's city shows
- Job types with their own share: they beat the default and the tech's share, and show in B475
- Asking before the page is left with an open row (the drawer did not ask either)
- Choosing between two businesses on the web
