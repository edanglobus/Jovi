# Shape: change the tech, pick a map app, copy the details (B770 to B773)

Edan, 2026-12-26: "make an option to change assignee on a job after an assign", "the navigate button ... will suggest couple of
apps", "make the details of a job a fast and easy way to copy info: location, phone". No API, contract, table or permission
change: `takeBackJob` (B109, B234) already moves an open job, or puts it back with no tech, and tells the techs.

## Change the tech, phone (B770)

- Owner job gets a Tech row under Status: who has it, and a small Change button. Waiting jobs say "No tech yet" and keep Assign
- The tech's job page gets "Change tech" at its end for a person who may assign (an owner doing their own job)
- Both open the sheet of "Who should take it?" (B377), route param `change`. While the job is accepted, on the way or arrived it is
  titled "Change the tech": who has it first ("Has this job now", no button), the others with Move, then "Take back, no tech yet"
- Move sends at once while the job is accepted: a move back undoes it. On the way, arrived, and every take back ask first, as
  someone may be driving or at the door. A busy tech asks as Assign does
- A job that lost its tech while the sheet opened shows the assign list; one that was closed says so
- The rules sit in `who-takes-it`: `changeTechRoute`, `view.ts` (mode), `send.ts` (two more calls)

## Pick a map app, phone (B771)

- `features/map-apps`, one door: `openDirections(address)`. The tech's job page, the next job on Today (after On my way), a customer's
  page and Owner job use it
- iPhone: the system's own action sheet (`ActionSheetIOS`): Apple Maps, Google Maps, Waze when installed, Copy address, Cancel.
  Google Maps shows also when it isn't installed: its https link opens the browser. No remembered pick: one tap, always the same place
- Asking if Waze is there needs `LSApplicationQueriesSchemes` in `app.json`; an app built before says no, so Waze is just not listed
- Android: `geo:` as today, where the system asks which app
- The links are `mapAppUrl(app, address)` in `@jovi/shared`, for the web too

## Copy, phone (B772)

- `features/copy-details`: `CopyCard`, "Contact details": a row each for phone and address; a press on the row copies it, the icon
  turns to a check and "Copied" is read out. "Copy all" on the band copies the job as text to paste in a chat
- The text is `jobCopyText` in `@jovi/shared`: type and number, day and time, name, phone, address, one per line. No notes and no price: a note on
  a customer is for the business only
- The phone copies as E.164 (it can be pasted in any app), the row shows it as read
- The card takes the place of Where on the tech's page. Owner job shows the customer in a `HeadCard` with Directions, Call and Text, then the card
- `expo-clipboard` is native: an app built before it shows the rows with no copy
- `InfoRow` in `@jovi/ui` gets `copy`; the `copy` icon joins the name map

## Web (B773)

- The job panel gets a Tech section on a job a tech holds: who has it and Change, which opens the list in place with Move and Take back
- Map in a panel's head becomes a menu: Google Maps, Apple Maps, Waze
- Details: a copy button beside the phone and the address, "Copy all" on the section's line
