# Shape: web Settings, Business (B474)

Part of `../2026-12-22-2340-setup-and-business-settings` (approved by Edan). Pictures:
`design/v4/onboarding/web-settings-business.png` and `web-settings-business-edit-share.png`.

`/settings` shows every setup answer as a row. Edit opens the row in place, one at a time, with Save and
Cancel. The "Business details" button and drawer go away. The business is the first with
`business.manage`, as today.

## Rows

All details come from one `getBusinessDetails`. "Details" below is `updateBusinessDetails` with only that field.

| Row            | Shows                                                                                   | Saved by                                                             | Needs             |
| -------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------- |
| Logo           | The logo, file name and size; else initials, "Your initials, until you add a logo"      | `startBusinessLogo`, PUT, `finishBusinessLogo`; `removeBusinessLogo` | `business.manage` |
| Name           | The name                                                                                | Details `name`                                                       | `business.manage` |
| Phone          | "(214) 555-0142"                                                                        | Details `phone`; blank sends null                                    | `business.manage` |
| Address        | One line (`addressLine`)                                                                | Details `address`, always whole                                      | `business.manage` |
| Google reviews | The place's name; under it the address and "The review email opens this page"           | Details `googlePlace`; search by `suggestBusinessPlaces`             | `business.manage` |
| Tech share     | "35% of each job, after parts"; under it who has a set share                            | `setBusinessSplit`; read by `getBusinessSplit`, `listMembers`        | see Permissions   |
| Settle-up day  | "Friday"; under it "This week closes Fri, Dec 25"                                       | Details `settleUpWeekday`                                            | `business.manage` |
| Team           | "3 techs, 1 invite waiting"; Open Team goes to `/team`                                  | nothing; read by `listMembers`, `listInvites`                        | `team.manage`     |
| Time zone      | "Central Time, Chicago" (the zone's own city); under it "Sets the day a job belongs to" | Details `timeZone`                                                   | `business.manage` |

Every route exists: no API route, contract or table changes.

## Kept from the drawer

- Logo: Upload, Replace and Remove act at once, never on Save; a file can be dropped on the row; the same
  file rule and messages; a failed read says so; a late upload never finishes in the next person's name (B390)
- Google: search 300 ms after the last key from 3 characters, one session token per opening, up to 5 cards,
  the saved place picked, Remove, the info line, the "not available" and "limited" lines
- Settle-up day: Monday to Sunday, Friday marked Default, the date previewed before Save, "You still close
  each settle-up yourself."
- API field errors under their field; a failed save keeps the row open. Details leave memory with the page

## New: address

The drawer only showed it. The row edits street, unit, city, state and ZIP. Country stays as saved, else
`US` (US pilot). The open row says what it is for: without an address no customer email is sent
(`composeCustomerEmail`). So it can be changed but not cleared here.

## Tech share is money

- Rows and the open form name each **active tech with their own share**: from `listMembers`, `active`,
  not `manages`, `techPercent` not null, also when it equals the default. A name that is missing shows
  the phone, else "A tech". Closed row: one tech is named, more are counted. Open row: all are named
- A tech who joined by invite always has their own share: the invite's percent is saved on them
  (`identity.join_invite`). So often every tech keeps their share and a new default only counts for new
  invites. The open row then says so, never that techs' pay changes
- Edan decided on 2026-12-23 (issue 771) that it stays so: a new default never changes the pay of a
  tech who already joined, even one whose invite was left at the default
- The owner role takes jobs too and follows the default unless their own percent is set, so then the row
  also says jobs the owner does
- The percent is picked at close: job, job type, tech, then the default (`pickSplitPercent`). The open row
  says jobs and job types with their own share keep it
- If the team can't be read, the row never says or hints that no one has a set share
- `setBusinessSplit` changes no closed job, no ledger line and no pending invite. Save sends it once

## The example money

The rule is `splitJob` in `apps/api/src/modules/ledger/domain/split.ts`. **It moves to `@jovi/shared`**
(`packages/shared/src/split.ts`) with `Party`, `SplitInput`, `JobSplit`, `SplitError` and its tests, unchanged.
The ledger's door exports it on, so no other API file changes. `pickSplitPercent`, `splitPartLines` and
`balanceChange` stay in the API: they decide real money, a screen never needs them.

Beside it, `exampleSplit(percent)`: $300, $40 in parts paid by the business. It answers the tech's share and
what the business keeps **after** its parts: `businessShare` less the parts. `splitJob` alone says $183 at
45%, as it pays the $40 back; the picture says $143. Setup (B472, B473) uses the same function.

## Permissions

- `business.manage`: the tab and page. Without it the Business tab is not shown and `/settings` opens My account
- Tech share is saved with `business.manage` and read with `team.manage`: the row needs both in this business.
  Team needs `team.manage`. Without it neither row shows nor is read; Settle-up day stays. The API decides

## Small choices (Claude's, easy to change)

- An open row with changes: another Edit does not open. The row stays, takes focus and says "Save or cancel
  this first." With no changes the other row opens
- Time zone list: Eastern, Central, Mountain, Arizona, Pacific, Alaska, Hawaii, and the saved one if it is another
- Tech share buttons move by 5 and stop at 0 and 100; any whole percent can be typed (parent)
- The preview changes while name or phone is typed. Its job, tech and $300 are fixed example words, for any
  trade. It is hidden from screen readers, and hidden under 900 px as in setup
- After a save every read on screen is asked again, so the sidebar's name and other pages' dates are right
- New pieces stay in `features/settings`. B322 and B472 move the receipt preview and the share input down to
  `features/ui` when they need them (other open PRs hold that folder now)
