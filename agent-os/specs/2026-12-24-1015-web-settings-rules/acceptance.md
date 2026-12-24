# Acceptance: the web's business settings rules come from `@jovi/shared` (B583)

Each line becomes one test with the same words. "Pin" is green before and after; "Red" fails until the code changes.

## Pins (behavior stays)

- [x] Given a blank, a US or an international phone, then `checkPhone` has no line; given "12", then "Enter a valid phone number."
- [x] Given a US zone, then `zoneText` says its name and city ("Central Time, Chicago"), for all seven; given "America/Halifax", then "Atlantic Time, Halifax"
- [x] Given setup's step 2 with a blank phone or one outside the US, then `checkBusiness` still says "Enter the business's 10-digit US phone."
- [x] Given setup's step 2, then a blank name says "Enter the business name.", 81 letters say "Use at most 80 characters.", and 80 letters or 80 emoji have no line

## Red (the name: one rule, the API's)

- [x] Given a name of control characters only, then `isBusinessName` is false
- [x] Given a name of 41 or 80 emoji, or 80 letters and half an emoji, then `isBusinessName` is true; given 81 letters or 81 emoji, then false
- [x] Given each of these names, then `isBusinessName` answers what the contract of `updateBusinessDetails` answers for the name once `oneLine` cleaned it
- [x] Given a name of 81 letters in Settings, when Save is pressed, then "Use 1 to 80 characters." shows under the field and nothing is sent

## Red (one rule for both apps)

- [x] Given the shared `isBusinessName` refuses a name, then Settings' `checkName` has its line and setup's `checkBusiness` says "Use at most 80 characters."
- [x] Given the shared `BUSINESS_NAME_MAX_LENGTH` is another number, then the Name field of Settings takes that many characters
- [x] Given the shared `isBusinessPhone` and `missingAddressFields` answer something else, then `checkPhone` and `checkAddress` follow them
- [x] Given the shared `addressBody` answers something else, when an address is saved, then that is sent
- [x] Given the shared `placeSearchText`, `PLACE_SEARCH_WAIT_MS` and `placeCards` answer something else, then the Google row asks for that text after that wait and shows those cards
- [x] Given the shared `zoneOptions` and `US_ZONES` hold something else, then the Time zone list shows those zones by those names
- [x] Given the shared `shareFacts` answers something else, then the closed and the open Tech share row name those techs and say who the default counts for
- [x] Given the shared `shareOf` reads a typed share another way, then Settings and setup's step 4 each send that percent
- [x] Given the shared `stepShare` answers something else, when − or + is pressed, then the share field shows that percent

## Permissions

No change: the lines of `2026-12-23-0013-web-settings-business` (`business.manage`, `team.manage`, business A and B) and of
`2026-12-23-0044-web-setup-first-steps` stay green as they are.

## Out of scope

- Any word or look, and any phone file. The phone sends a name with a tab inside as typed, and gets a 400: its own row
- The Name field stops typing at 80 as a browser counts, where most emoji are two
- The Team row's waiting invites: they follow the API's `expired` of the last read, not the clock (`isInviteExpired`)
- Address parts with odd characters (out of B571 too); one shared `addressForm` for both apps
- `features/{jobs,money,notifications,calendar,insights,dashboard}` and `features/ui/ErrorState.tsx`: open PRs hold them
