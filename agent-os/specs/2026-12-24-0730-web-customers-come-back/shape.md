# Shape: customers who come back, on the web (B465, web half)

Parent: `2026-12-22-2030-insights-v4` ("Customers who come back"), approved by Edan on 2026-12-22. Pictures:
`design/v4/insights/web-returning-customers.png` (Figma 375:7339) and the third card of the act row in
`web-insights.png`. The API is there: `2026-12-23-0007-returning-customers-api` (B464).

## Scope

- The card "Customers who come back" on `/insights`, third in the row with Unpaid and Estimates
- Its page, `/insights/customers?month=2026-12`, opened by "See who comes back"
- Call again: the card "To call again" on that page, with Call on each customer

**The phone half stays open in B465**: `phone-returning-customers` (375:8623) and `phone-call-again` (375:8998).

## Reads (no API, contract or database change)

| Id                      | Used for                            | Asked                                           |
| ----------------------- | ----------------------------------- | ----------------------------------------------- |
| `getReturningCustomers` | The Insights card's title; the page | For the shown month; needs `analytics.view_all` |
| `listCallAgain`         | Names on both, always as of today   | Only with `customer.view` in the same business  |

The business is the one Insights shows: the first with `analytics.view_all`. The API decides every number, order
and title kind. The screen puts two counts together, never money: new and came back jobs are the "87" of
"20 of 87 jobs" (B464: they add up to the month's done jobs), and "3 more booked" is
`jobsAdded + jobsWithoutPrice` (B464's rule).

## The card on Insights

- Title "20 of 87 jobs came from past customers", the first 3 to call again, "See who comes back"
- The title is the shown month's. The names are today's: on an earlier month the small line above them says
  "To call again today". With nobody to call: title and button only
- Without `customer.view`: title and button, no names, the list is not asked
- As its two neighbors: also on a month with no job, not under 10 jobs ever, not on a tech's page

## The page

Top to bottom as the picture. Back goes to Insights on the same month; the month menu is Insights'.

| Card                     | Says                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Kept from past (tint)    | Money kept, "20 of 87 jobs, and 3 more booked by December 31", the running line. A finished month has no booked part     |
| New and returning        | "23 of 100 jobs are from past customers, same as November" (or more than, fewer than, or no month); 6 columns, two parts |
| Four numbers             | Jobs from past customers, Their average job, Came back in 2 months, To call again                                        |
| To call again            | "6 good customers went quiet", 5 rows: name, "4 jobs, last in August", Call. "See all 6" opens the rest in the card      |
| Your best customers      | "Hill Country Rentals used you 9 times", up to 5: jobs, last job, charged                                                |
| What brings people back  | "After Smart lock install, 35 of 100 customers come back", a bar per job type with "7 of 20" and 35%                     |
| By tech on the first job | "Customers come back most after Carlos", the same bars; the note names the rate's months                                 |

Without `customer.view` the page has no "To call again" and "Your best customers" cards. The count "To call again"
stays in the four numbers: it names no one (B464).

## States

| State                               | Insights card                                                   | Page                                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Loading                             | One gray box in its place                                       | Header, then Insights' loading look. While only the list loads: a gray box in its place                                     |
| Failed                              | "Customers who come back couldn't load", Try again (both reads) | Insights' error with Try again. Only the list failed: its card says "Customers to call again couldn't load"; the rest stays |
| Failed after it showed              | Keeps what it had                                               | Keeps the numbers under "Couldn't refresh", also when only the list failed; offline: the offline banner                     |
| Access gone (403, 404, no business) | The failed look; held names go away, also after a later 500     | The same, by the one rule under this table                                                                                  |
| No `analytics.view_all`             | Insights' own "No access to insights"                           | The same, with no month menu, and nothing is asked                                                                          |
| Empty                               | No jobs done: "No jobs done to compare"                         | Every card says its own: $0, "No jobs done to compare", "Not enough jobs to compare yet", "No good customers went quiet"    |
| Under 10 jobs ever                  | Not shown, not asked                                            | Goes to Insights, which shows the first jobs                                                                                |

**One rule for a refusal** (B566): any 403, 404 or `no_business` on any Insights read drops every other answer
held of that business. What is on screen is asked again; another business's data stays. An earlier version kept
the other months when a tech was not found. That was too weak: a removed member gets the same `not_found`, so
names came back after a 500. The new rule is stricter, not weaker: nothing outlives a refusal, and a tech who
really doesn't exist costs only a fresh read. A refused read is asked again when a page opens, the tab or the
connection comes back, or on Try again, never because another read came back (that would loop).

## Web

- Route `routes/insights-customers.tsx` with a one-line page file and `lazyPage`; `insightsSearch` for the month;
  a line in `router.test.ts`. The URL holds only the month, never a customer
- `returning-customers.ts` (words, rows), hooks `use-returning-customers.ts` and `use-call-again.ts`, the page thin.
  Reuse `insightHead`, `insightSizes`, `runningChart`, `monthWord`, `callUrl`, `MonthPicker`, `CardsRow`
- Words in the web's `en.ts`: the phone would load them before it has the screens
- `ColumnChart` parts get an optional number drawn inside (the picture has it, and no scale). The number is said
  once to a screen reader, by the column's words. It is dark, not the picture's white: white on the blue is 3.5:1,
  under the 4.5:1 of small text. A part too low for its number has none; the column's tip and words say it
- `PersonList`, a new part: people inside a `ChartCard` (`ListRow` has a `GroupCard`'s padding)
- `StatStrip` `divided`: lines between numbers with no bars. `RankTable` `nameOnTop`: on a phone the name goes over
  three long numbers

## Small decisions (easy to change)

- "See all 6" opens in place: there is no web picture of a list page. The answer holds 100 at most, so with more
  the link says "See the first 100"; the title still says the total
- "last in August" is this month or one of the 11 before it; from the same month a year ago on it gets its year,
  "last in August 2025"
- A month to come in the URL is a wrong month: the API answers 400, so the current month shows
- The job type is the owner's own word, so the title says "After Smart lock install", without "a"
- The picture's note says "who booked again"; the rule is a finished job, so it says "who came back"
- "To call again" is today's: on an earlier month its card and number say "To call again today"
- A customer saved with no name is "No name"; Call is still there

## Out of scope

- The phone screens (the open half of B465)
- **Question for Edan**: the picture has an Export button. No export of customers exists, and the parent spec does
  not say what is in the file. B464 left it to B465. This page ships without the button. Should there be one, and
  is it the month's numbers, the call again list with phones, or the jobs of past customers?
- Rows that open the customer, columns that open jobs, marking a customer as called, sending a message: not in the
  parent spec
