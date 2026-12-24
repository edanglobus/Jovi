# Shape: phone business settings (B476)

The phone part of `../2026-12-22-2340-setup-and-business-settings/` (approved by Edan). Rules and words come from the
web: `../2026-12-23-0013-web-settings-business/` (B474). Pictures: `design/v4/onboarding/phone-me.png`,
`phone-business-settings.png`, `phone-tech-share.png`. No API, contract, permission or table change, no new library.

Today Me has loose rows Job types, Settle-up day and Team, each for the first business only. Name, phone, address,
Google reviews, the default share and the time zone can't be changed on the phone.

## This PR and part 2

Everything drawn is built here, but the logo. Left for part 2, each its own row:

- **Logo (B581).** The phone has the picker (`photoPickerFor().choose()`) and a shrinker, but the shrinker makes only JPEG, so a
  see-through PNG logo would lose its background; `put` sends only kept job photos; and iOS asks for photos with "a photo
  of the finished work", which would be untrue. It needs a PNG way in `features/photos` and new words in `app.json` (a new
  build). Open PRs 872 and 882 hold `app.json` and the app's config. Phone setup (B473) needs the same piece
- **Job types: name, price, add, stop offering (B582).** The row and today's screen (prices shown, share changed) stay. The phone
  has no picture of one open job type, and its save rules are long (B475)

So the first row reads "Name and phone" until part 2 makes it "Name, phone and logo".

## Me

A card at the top of Me, before the other rows: one row per business where the token has `business.manage` or
`team.manage`. Avatar with initials, the name, "Prices, tech pay, receipts", chevron. It opens `/business/<id>`.

- Order: the API's (`useBusinessNames`), then the token's others by id. A name that is not read: "Business 1", by its place
- The rows `JobTypesLink`, `SettleUpDayLink` and `TeamLink` go. All other rows of Me stay as they are (B354 restyles Me)

## Routes

| Route                                                                        | Opens as | Shows                                                   |
| ---------------------------------------------------------------------------- | -------- | ------------------------------------------------------- |
| `/business/[businessId]`                                                     | page     | Business settings                                       |
| `/business/[businessId]/[part]`                                              | page     | `contact`, `address`, `reviews`, `share` or `time-zone` |
| `/job-types/[businessId]`, `/team/[businessId]`, `/team/invite/[businessId]` | as today | Unchanged. Get started still opens the first and last   |

An unknown part goes back to the page. The business id is checked against the token first: a business the person can't
manage reads nothing and says "The owner manages this business".

## The page

Title: the business's name. "‹ Me".

| Part               | Row                  | Value                               | Opens                       | Needs                             |
| ------------------ | -------------------- | ----------------------------------- | --------------------------- | --------------------------------- |
| What customers see | Name and phone       | none                                | `contact`                   | `business.manage`                 |
|                    | Address              | "Not set", or none when set         | `address`                   | `business.manage`                 |
|                    | Google reviews       | "On" or "Not set"                   | `reviews`                   | `business.manage`                 |
| Work and pay       | Job types and prices | how many                            | `/job-types/<id>`           | `team.manage`                     |
|                    | Tech share           | "35%"                               | `share`                     | `business.manage` + `team.manage` |
|                    | Settle-up day        | "Friday"                            | today's sheet, on this page | `business.manage`                 |
| People             | Team                 | "3 techs" (active, not who manages) | `/team/<id>`                | `team.manage`                     |
|                    | Invite a tech        | none                                | `/team/invite/<id>`         | `team.manage`                     |
| Region             | Time zone            | "Central"; not a US zone: its city  | `time-zone`                 | `business.manage`                 |

- A row without its permission is not shown and its read is not asked; a part with no rows has no title
- Reads: `getBusinessDetails` (the key Money's settle-up day uses today), `getBusinessSplit`, today's job types read, and
  Team's read through the team door (`useTeamRead`). Read again when the page comes to the front, and on pull
- Each read stands alone. One fails: its rows say "Couldn't load", the others work, and Try again asks the failed ones. Offline:
  the last read stays, with a line
- 403, `no_business` or 404 is the query's answer, `{ refused: code }`, never its error (as Team): nothing read before stays. A
  save answered so does the same to every read held of this business, the team's names and phones too

## The edit pages

"‹ Business", a title, the fields, Save at the bottom (over the keyboard). One local frame, `EditPage`, from `TabPage`.

- Save sends only the changed field and goes back. Nothing changed: sends nothing and goes back
- One save at a time; fields are read-only while it is on its way. It fails: the page stays with what was typed and says so
- **After a save with no clear answer** (no answer, one that can't be read, a 5xx) it may have been saved, so the next Save
  sends the value also when it is the old one again. The share is money: saying "nothing changed" would be wrong
- After a save this page's and Team's reads are asked again, plus what the save changes elsewhere: a name the businesses' names,
  a share My month and the owner's job, a time zone every read (it moves days and months)
- A refused save stops the reads on their way before it drops what is held, else a late answer would bring it back
- 403 or 404 to a save: the page says who manages the business and the typed values go
- A 400 puts its line under its field. A background read never changes what is typed. Back drops it without asking

| Page      | Fields and words                                                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| contact   | Name (1 to 80), Phone (blank sends null). "On receipts, invoices and emails."                                                                                                            |
| address   | Street, Unit (optional), City, State, ZIP; sent whole; country as saved, else US. Not cleared here. "Customer emails need it: without an address none are sent."                         |
| reviews   | Search from 3 characters, 300 ms after the last key, one session token per opening, up to 5 places to pick plus the picked one, the saved one picked, Remove. An old answer never counts |
| share     | See below                                                                                                                                                                                |
| time-zone | The seven US zones, and the saved one when it is another; a check on the pick. "Sets the day a job belongs to"                                                                           |

Settle-up day keeps today's sheet, words and save.

## Tech share is money

`phone-tech-share.png`. − and + move by 5 and stop at 0 and 100; the big number is a field, any whole percent can be typed.

- The card "A $300 job with $40 in parts": a bar and three lines, all from `exampleSplit`: "Parts, back to whoever paid" $40,
  "Your tech, 45% of $260" $117, "You keep" $143. The bar has a part for each amount above zero and is hidden from screen readers
- Under the title: "Of each job, after parts." and who has a set share: one tech by name and percent, more by count
- Under the card: whose pay it changes, in the web's words. A tech who already joined has the invite's percent saved on them,
  so a new default **never changes them** (Edan, issue 771). Every active tech has one: "for new invites only", or "for new invites and
  jobs you do yourself" when an active owner takes jobs on the default. All with a set share are named. Then "Closed jobs don't
  change." and that jobs and job types with their own share keep it
- The team can't be read: "Techs with a set share keep it.", never a hint that there are none
- Save sends one `setBusinessSplit`, never `setMemberPercent`

## Shared rules (`packages/shared/src/business-settings-rules.ts`, new, no words in it)

What both apps decide the same way: name and address checks, `addressBody`, the place search's length, wait and cards, the US
zones by key, `shareOf` and `SHARE_STEP`, and `shareFacts(members)` (who has a set share, every tech has one, the owner follows the
default). **The web keeps its copies for now** (it shares these rules in B583): PR 879 holds `apps/web/src/features/settings`, PR 870 `features/ui`. As in B480,
the words stay in each app's `en.ts`, the same sentences as the web's.

## Existing tests that change

| File                                      | What changes                                                                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `business-settings/settle-up-day.test.ts` | Only "row on the Me tab": the row is on Business settings now. Sheet and save lines stay, but a refused save also gives the API's code |
| `business-settings/job-types.test.ts`     | Only "Entry": the row is on Business settings, for each business. The rest stays as is                                                 |
| `team/invite-tech.test.ts`                | The Team row is on Business settings, for each business                                                                                |
| `help/help.test.ts`                       | "Go to Me, tap your business, then Invite a tech."                                                                                     |
| Any that reads Team's "‹ Me"              | Team goes back to "‹ Business"                                                                                                         |

## Size

The cap is 5,600,000 bytes. Open PRs 873 and 876 leave no room together, so **this merges after 882 (B575)**. Own growth: at most
45,000 bytes (measured 44,656; autopilot default, was 25,000), with the three old Me rows and their rules deleted. It is all this
feature's own code (no library, nothing pulled in). Never raise the cap here.

## Small choices (Autopilot default, easy to change)

- A person with only `team.manage` still gets the row, with Job types, Team and Invite: they have those rows today
- The edit pages with no picture (contact, address, reviews, time zone) use the frame of the drawn Tech share page
- "Today it is $91 and $169" (web) is not on the phone: the picture leaves it out
- Tech share's step is 5, as on the web and in the parent spec; job types keep their step of 1
- `ListRow` gets `value` (gray, before the chevron), as PR 873 is in. The bar and the big number stay in the feature
- The big number does not grow with the phone's text size, and is smaller under 360 wide: "100%" must fit between − and +
- `Refused`, `refusedOf` and `isRefused` moved from My month to `@jovi/shared`, as this is the third place that needs them

## Order with open PRs

PR 880's Customers row on Me stays, last. 873, 876, 878 and 880 also change `en.ts`, `_layout.tsx` or
`apps/mobile/AGENTS.md`: add lines next to this feature's own, keep both sides in a merge.
