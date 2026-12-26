# Shape: customers who come back, on the phone (B465, phone half)

Parent: `../2026-12-22-2030-insights-v4` ("Customers who come back"), approved by Edan on 2026-12-22. The web half,
`../2026-12-24-0730-web-customers-come-back` (#895), has the rules; this slice shows the same ones. Pictures in
`design/v4/insights/`: `phone-returning-customers` (375:8623), `phone-call-again` (375:8998), and the third row of the
card under the four numbers in `phone-insights`.

No API, contract, table or permission change. Two reads that are there: `getReturningCustomers` (`analytics.view_all`)
and `listCallAgain` (`customer.view` too). The API decides every number, order and title kind.

## What shows

**The row on Insights**, third in the card with Unpaid and Estimates (B593). It opens `/insights/customers?month=…`.

| When                                        | Title                       | Line                                     |
| ------------------------------------------- | --------------------------- | ---------------------------------------- |
| Some to call again                          | "6 customers to call again" | "20 of 87 jobs came from past customers" |
| Nobody to call again, or no `customer.view` | "Customers who come back"   | the same                                 |
| No job done in the month                    | as above                    | "No jobs done to compare"                |
| An earlier month                            | as above                    | none: the card's band says "Today"       |

**The page `/insights/customers`**, top to bottom as the picture:

| Card                                | Says                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| Kept from past customers (the tint) | "$2,393", "20 of 87 jobs, and 3 more booked by December 31", the line by day                       |
| Two numbers                         | "Average job" $212, "$221 for new"; "Back in 2 months" 22%, "43 of 193"                            |
| To call again                       | "6 good customers went quiet", 3 rows with Call, "See all 6"                                       |
| New and returning                   | "23 of 100 jobs are from past customers, same as November", 6 columns in two parts, numbers inside |
| What brings people back             | "After Smart lock install, 35 of 100 customers come back", a bar per type                          |
| By tech on the first job            | "Customers come back most after Carlos", a bar per tech                                            |
| Your best customers                 | "Hill Country Rentals used you 9 times", up to 5: "9 jobs, last in December", $2,140               |

**The page `/insights/call-again`**: every customer of the answer with Call, and "A customer leaves this list when you
book them a job." Always as of today, so it has no month.

## States

| State                  | Insights row                                                                        | Customers page                                                    | Call again page               |
| ---------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------- |
| Loading                | Both reads on their way: one row. Only this one: its title, "Loading your numbers…" | "Loading your numbers…"; only the list: in its card               | "Loading your numbers…"       |
| Failed                 | "Customers who come back couldn't load", Try again                                  | The words and Try again; only the list: in its card               | The words and Try again       |
| Failed after an answer | Stays, with the card's note for old numbers                                         | Stays, with the same line on top                                  | Stays, the same line          |
| 403 or 404             | No row. The money read or the month refused: no card at all                         | "You can't see Insights here"; only the list: no names, see below | "You can't see Insights here" |
| Fewer than 10 jobs     | Not shown, not asked                                                                | Insights shows in its place                                       | The list, mostly empty        |

**Only the money read is on its way.** The card has the pages' usual "Loading your numbers…" row where Unpaid and
Estimates will be, and the row of customers who come back under it. No "$0" and no "Nobody owes you money" before the
answer says so. The same the other way round: the money rows, then this row with its title and "Loading your numbers…".

**Names after a refusal.** As `orRefused` / `unlessRefused` (#989): a refusal is the read's answer, so a later failed read
keeps it. Any month held of the numbers becomes that refusal too, because the page opens with what Insights holds. A
money read that is refused does the same. Your best customers waits for the list's first answer. The numbers refused: the held list leaves memory, so its names and phones do not come back
when the next read fails. The list refused: Your best customers goes too, as both need `customer.view`; it is back only
when the list is. Every held month loses them, as Insights keeps its numbers when the page closes, and a read on its way
is stopped and asked again. A page that closes keeps nothing (`ownPayLife`).

## Code

**Shared** (`packages/shared/src/insights/returning-customers.ts`, new): `returningCustomerWords(tools)`, next to
`ownerInsightWords` and given the same kind of tools. These rules are only in the web's `returning-customers.ts` now
and move with their words, so there is one copy:

- the month of a last job, with its year from 12 months on, in the business time zone; a customer row (name, "4 jobs,
  last in August", `callUrl`)
- "20 of 87 jobs…" for the row and for the page, with "3 more booked"; the money kept and its `runningChart`
- the share title and its months; the rate rows; the titles after a job type, after a tech and of the best customers
- the head of To call again, and "See all 6" or "See the first 100"

The web keeps its hover tips, tables, links, four numbers and note, and its functions keep their shapes: **its tests pass
unchanged**. The words both apps say move from the web's `en.ts` to `insightTexts`, same keys; words of one app stay in
its own `en.ts`, as the phone ships all of `insightTexts`.

**`@jovi/ui`**: a bar of the phone's `ColumnChart` gets an optional `number`, drawn inside a stacked part that has room
for it. Dark, not the picture's white: white on this blue is 3.5:1 (as the web's). The column's `title` says it aloud.

**Phone** (`features/insights`):

- `customers-back.ts`: the two reads and what the row and both pages say. Not in `insights.ts` (616 lines).
  Keys `[...ownPayKey(userId), "returning", businessId, month]` and `[..., "callAgain", businessId]`, with `ownPayLife`,
  `refusedOf`, and `askOwn` for a month to come
- `hooks/use-customers-back.ts`; `components/CustomersBackCards.tsx` and one `CallRows` that both pages use;
  `screens/ReturningCustomersScreen.tsx`, `screens/CallAgainScreen.tsx`; both in `OwnPayPage`
- Routes `app/insights/customers.tsx` and `app/insights/call-again.tsx`, a line each in `_layout.tsx`: pages, not sheets
- `insightsAccess` gets `canSeeCustomers`: `customer.view` in the same business. Insights holds the running month without its
  name, so the page opens with that answer at once and reads again, as the parts do (`sameMonth`)
- The row is added to the card in `useInsights`; `OwnerCards` gives a row with an `href` its press

## App size

Limit 5,930,000 per platform, about 70 KB left. Expected: 12 to 18 KB. Measure both platforms at the build with
`expo export --clear --platform ios --platform android --source-maps` against the base and write the numbers here. Over
25 KB: look for what came along before going on. `bundle-limit.json` does not change. No new package or picture.

Measured on 2026-12-26 against `f594e42b`, bundle and assets in bytes. More than expected, under the 25 KB mark:

| Platform | Before    | After     | Change  | Left   |
| -------- | --------- | --------- | ------- | ------ |
| iOS      | 5,857,360 | 5,880,240 | +22,880 | 49,760 |
| Android  | 5,861,214 | 5,883,938 | +22,724 | 46,062 |

After the review fixes, with pre-develop at `4fc2494d` merged in: iOS 5,886,228, Android 5,890,046, so 39,954 left. That base
was not measured on its own.

## Looked at

In a throwaway Storybook with the real screens and hooks, on 2026-12-26: both pages and Insights, at 393 beside the
pictures, at 320, and at 320 with the text 1.35 and 2 times as large. `fontScale` was set and each text's size and line
grown in the browser, as a phone does; big amounts were made to fit by hand. Not looked at on a phone. The tab bar was not drawn.

| Width, text | Customers who come back     | Call again | Insights (its row) |
| ----------- | --------------------------- | ---------- | ------------------ |
| 393         | holds                       | holds      | holds              |
| 320         | holds                       | holds      | holds              |
| 320, 1.35   | holds                       | holds      | holds              |
| 320, 2      | **the page's title is cut** | holds      | holds              |

- Every Call was pressed at each size and opened its number: 87 by 44 at the least, inside the screen, nothing over it
- **Open**: at 320 the title "Customers who come back" fits up to 1.55 times. From 1.6 the word "Customers" is wider than the
  line; at 2 the title is 359 wide in 280, so it is cut and the page scrolls sideways (379 in 320). It is `TabPage`'s title
  (`@jovi/ui`, 34 px, no limit on its growth), which every page under a tab uses, so it is not changed here. `min-w-0` on it
  stops the scroll, but then "Customers" breaks inside the word; a `maxFontSizeMultiplier` of 1.5 would keep it whole
- Differs from the picture on purpose: numbers inside the columns are dark, avatars have the app's colors

## Defaults (autopilot, easy to change)

- The row opens Customers who come back, not Call again: it is the only way to that page, and the web's card does the same
- Without `customer.view` the row does not count customers to call: there is no list to open
- Call beside a customer says "This phone couldn't open the call." under its own row, as the list can be 100 long
- Both pages' back says "Insights" and goes there, as in the pictures, also from Call again. The phone's own back gesture
  goes one page back
- 3 rows on the page, as the picture; "See all" only with more than 3. It opens the page; the web opens it in place
- With more than 100, the list says "The first 100 of 130" under it: the answer holds 100 at most
- No month arrows on the page, as the picture. On an earlier month the month stands under the title
- "After Smart lock install", without "a": the type is the owner's own word (as the web)
- The web's note about which months the rates count is not in the phone's picture, so it stays on the web

## Out of scope

- Export: `needs-edan` #906
- Rows that open the customer, columns or bars that open jobs, marking a customer as called, sending a message: not in the
  parent. Taps on Unpaid and Estimates: B592, B589
