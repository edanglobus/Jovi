# Acceptance: setup and business settings

## Trade packs (B471)

- [ ] Given each trade key, then its pack passes `tradePackSchema`, has no prices, and every icon is one the
      phone and the web can draw
- [ ] Given "other", then the business is created with no job types
- [ ] Given a pack, when a business is created with it, then its job types are loaded in order
- [ ] Given step 4 is confirmed with nothing changed, then Get started shows the first step done

## Web setup, steps 1 to 3 (B322)

- [ ] Given a new owner, when setup opens, then the trades show, and Continue without a pick says to pick one
- [ ] Given a trade is picked, then the preview shows that trade's job types
- [ ] Given a name and phone, when typed, then the receipt preview shows them
- [ ] Given an empty name or a bad phone, then the line shows under the field and nothing is sent
- [ ] Given a failed save, when Continue is pressed again, then one business exists, not two
- [ ] Given a logo that fails, then setup goes on and says it can be added in Settings
- [ ] Given a job type is unticked, when Continue is pressed, then New job no longer offers it
- [ ] Given no prices, then Continue works; given from above to, then the line shows
- [ ] Given a reload on step 3, then step 3 shows the same business
- [ ] Given a page under 900 px, then the preview is hidden and nothing scrolls sideways

## Web setup, steps 4, 5 and Ready (B472)

- [ ] Given "I have techs", then the share starts at 35% and the example is the same as the split rule gives
- [ ] Given a share of 45%, when Continue is pressed, then the business default is 45%
- [ ] Given "I work alone", then the share is hidden, step 5 is skipped and Ready has no Invited row
- [ ] Given the invite is sent or skipped, then Ready shows, with the person's name only when sent
- [ ] Given Finish later, then Today opens with the Get started card
- [ ] Given Ready, then each Edit opens the right row in Settings

## Phone setup (B473)

- [ ] Given a new account with no business and no invite, then the app offers setup, not an empty home
- [ ] Given a person who came from a tech invite, then setup is never shown
- [ ] The lines of B322 and B472 on the phone, with no preview panel; the receipt and the example show in the page
- [ ] Given no connection, then Continue says so and keeps what was typed

## Web Settings, Business (B474)

- [ ] Given each row, then it shows the saved value, or Not set with Add
- [ ] Given Edit, then only that row opens; Save sends only that field; Cancel puts the old value back
- [ ] Given an open row with changes, when another Edit is pressed, then the typed value is not lost silently
- [ ] Given a new default share, then the techs with their own share are named and keep it
- [ ] Given the move is done, then all the Business details drawer could do still works, and the drawer is gone
- [ ] Given a person without `business.manage`, then the tab is not shown

## Web Settings, Job types (B475)

- [ ] Given job types, then each shows its usual price or Add price, and its share or Business default
- [ ] Given one is opened, then name, prices and share save, and "Stop offering" asks first
- [ ] Given Get started's first step, then it opens this tab

## Phone business settings (B476)

- [ ] Given an owner of two businesses, then Me shows two rows and each opens its own settings
- [ ] Given a tech, then no business row shows
- [ ] Given each setting, then it can be changed and the row shows the new value
- [ ] Given Team, then the Team screen opens
