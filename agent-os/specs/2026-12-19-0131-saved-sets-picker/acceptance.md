# Acceptance: Saved sets picker on the phone Jobs tab (B199)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F10 ("Saved filters", "saved filters are data per
business", "Techs search only their own jobs"); `reference/v0-acceptance.md` "F8, F10" and
"Security and permissions". Design N.6 `jobs-saved-sets-sheet.png` (approved 2026-12-18).

## Bookmark (phone)

- [ ] Given the Jobs tab, when it shows, then a "Saved sets" bookmark button is on the title row
- [ ] Given the bookmark button, when it is pressed, then the Saved sets sheet opens with "Saved sets" and "Filters you use often, one tap away."

## Saved sets sheet (phone)

- [ ] Given three saved sets, when the sheet shows, then it lists them in the order the API answers (last changed first), each with its name and summary
- [ ] Given a set with tech Mike and this week, when its summary shows, then it reads "Tech: Mike · This week"
- [ ] Given a set with status Done, payment Cash and no date, when its summary shows, then it reads "Status: Done · Payment: Cash · Any time"
- [ ] Given no saved sets, when the sheet shows, then only the title, subtitle and Save current filters show
- [ ] Given the sheet, when it shows, then there is no rename or delete hint

## Pick a set (phone)

- [ ] Given a set with tech Dani, cash and this month, when it is picked, then the sheet closes and the list asks `searchJobs` with `techIds` [Dani], `paymentMethods` [cash] and `from`/`to` of this month in the business time zone
- [ ] Given a set saved as "this_week", when it is picked in a later week, then `from`/`to` are the week it is picked in
- [ ] Given a set is picked, when the list shows, then the chips read "Filters · N" and one chip per pick, as picks made in the filter sheet
- [ ] Given a set with status Open, when it is picked, then the list asks with every status before a close (as the Open chip)
- [ ] Given typed search text, when a set is picked, then the search text stays
- [ ] Given a set whose tech is not among the calendar techs, when it is picked, then the list still asks with that tech id and the chip reads "Technician"

## Save current filters (phone)

- [ ] Given picks Dani and Cash on the list, when Save current filters is pressed, then `saveFilters` is sent with name "Dani · cash" and those filters (date relative, not fixed dates), and the sheet lists the new set
- [ ] Given no picks on the list, when the sheet shows, then there is no Save current filters button
- [ ] Given a save answered 422, when Save current filters is pressed, then the sheet says "You keep 20 saved filters already" and stays open
- [ ] Given a save that fails another way, when Save current filters is pressed, then the sheet says the filters couldn't be saved and stays open

## Permissions

- [ ] Given a tech, when they open the Jobs tab, then the bookmark button shows and they can pick and save sets (every member may save, B153)
- [ ] Given a tech picks a set holding another tech's id, when the list loads, then it shows only the tech's own jobs (`searchJobs` re-filters; no new access in the app)
- [ ] Given a person in businesses A and B, when the sheet lists sets on A's Jobs tab, then it asks `listSavedFilters` with A's `businessId` only

## Out of scope

- Cap of 10 sets per person (design) vs 20 (API) and rename or delete (swipe): questions for
  Edan. "$X owed to you" (Edan #267: left out). Sheet loading, error and empty looks (no design).
  See `shape.md`
