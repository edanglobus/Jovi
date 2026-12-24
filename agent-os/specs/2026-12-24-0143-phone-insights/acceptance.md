# Acceptance: phone Insights, one tech, first jobs (B461)

Each line becomes one test with the same words. (P) = from "Screens" in `../2026-12-22-2030-insights-v4/acceptance.md`.
The example is December 22, 2026 of the pictures. Fields per card: `shape.md`.

## Insights

- [x] Given Insights, then the first card is what the owner kept, and only it is tinted (P)
- [x] Given December 22 and 11 priced booked jobs, then it says "You kept this month", "$10,474" and "About $11,755 by December 31, with the 11 jobs already booked"
- [x] Given booked jobs with no price, then it says they are not counted; given a finished month, then "You kept in November", no expected line, no booked line and no Today
- [x] Given kept is below 0, then it reads with a minus, the line goes below 0 and its bars are empty
- [x] Given December 22, then Charged reads "$19,065" with "$16,260 by Nov 22"; a finished month says "in"; with no month before there is no such line
- [x] Given Canceled, then its line is the rate as sent
- [x] Given `kept_share` 5500, then "You keep $55 of every $100 you charge"; given `nothing_kept`, then it says so
- [x] Given the six months, then each column stacks kept, techs' pay and parts, and its words say charged and all three
- [x] Given job types, then each says kept, its jobs and kept per job, in the API's order, and the best per job is marked in words too
- [x] Given `not_enough_jobs`, `no_jobs` or a null title, then the card says so or shows only its topic, and names nobody
- [x] Given the owner taps a tech, then that tech's page opens (P), on the same month
- [x] Given jobs closed with no tech, then that row says "Unassigned" and opens nothing; a removed tech reads "Removed person"
- [x] Given `busiest` Friday 16 to 20, then "Friday, 4 to 8 PM, is your busiest time"; `toHour` 24 reads 12 AM
- [x] Given the grid, then the days go Monday to Sunday, the hours start at 6 AM, and each block's jobs can be read
- [x] Given an answer whose numbers don't add up, then every number still shows as sent
- [x] Given Insights, then no row or words about unpaid money, estimates or customers to call again show

## The four parts

- [x] Given What got away, Areas, How they found you and How they paid, then each row's line is its card's title, and a tap opens its page on the same month
- [x] Given What got away, then its page has a row per reason with jobs and the quoted price, and names jobs with no price; given 0 jobs, a calm line and no rows
- [x] Given an area or source with a null name, then it is last and reads "No area" or "Not set"
- [x] Given How they paid, then what was paid to you and to your techs shows as sent, and a row per method
- [x] Given a part that is none of the four, or a month that is no month, then Insights shows, not an empty page

## One tech

- [x] Given Dani at 35%, then the header says "December, 35% share"; with no percent only the month
- [x] Given Dani's December, then the card says "You kept from Dani's jobs", "$4,047" and "32 jobs, $7,135 charged, $2,179 to Dani"
- [x] Given each `jobs` and `bill` of the team, then the title has its own words, and `bill` null leaves its half out
- [x] Given a team average of 290 and 17 tenths, then "Team average 29" and "Team average 1.7" show, each with a mark on its bar; given `team` null, no such card
- [x] Given `bestMonth` November, then "November was the best month with Dani" and only its column is blue; December while it runs is "the best month so far"; null names none
- [x] Given `mostDoneIds` with two, one or none, then "Mostly Lockout and Car key", "Mostly Lockout", or no card
- [x] Given `team.manage` and a phone, then Call opens the dialer with it; else there is no Call, and the page still shows when that read fails
- [x] Given `team.manage` is taken away while the page is open, then the phone already read is gone
- [x] Given an id that is no tech of this business, or not an id, then "This tech wasn't found" with the way back
- [x] Given a tech with no job in the month, then "$0" and "No finished jobs in December" show, with no job types

## First jobs

- [x] Given fewer than 10 jobs ever, then the page shows the jobs and no charts (P), and no month arrows
- [x] Given 3 jobs, then "You kept so far", "3 jobs, $575 charged", each with type, tech and day, and "7 more jobs and this page can compare" with 3 of 10 pieces full
- [x] Given `mostKeptJobId` null, then no job is named the most
- [x] Given no job yet, then "$0", "Your line starts with the first closed job.", "10 closed jobs and this page can compare" and the outlines, which a screen reader skips
- [x] Given `job.create` in this business, then New job opens the New job sheet; without it there is no button

## Month, states and layout

- [x] Given the arrows, then the month before and after are asked, up to 11 back, and there is no next in the running month
- [x] Given a month with nothing done or canceled, then "$0", "No finished jobs in October" and Where the money went show, and no other card
- [x] Given loading, offline or failed with nothing read, then the words show, with Try again for the last two; an answer already read stays, with a line over it
- [x] Given another month or tech is loading, then no number of the last one shows under its name
- [x] Given the page shows again or the app comes to the front, then it is read again
- [x] Given a chart, then each value can also be read as text, with a screen reader and without color (P)
- [x] Given 320 wide or large text, then cards stack and nothing is cut; also at 393 nothing scrolls sideways (P)
- [x] Given any of these screens, then no time on job, no pay per hour and no customer's name shows (P)

## Shared

- [x] Given `insightTexts` and `ownerInsightWords` in `@jovi/shared`, then both apps use them, and neither has a second copy of a shared word or rule
- [x] Given the web's tests of Insights, one tech, History, Compare and payroll, then they pass unchanged
- [x] Given My month's tests of its chart, then they pass unchanged on the shared function
- [x] Given `BarList`, `ColumnChart` and `ProgressBar` without the new props, then they draw as before
- [x] Given `HeatGrid` and `OutlineChart`, then `@jovi/ui` exports each, with a story, and a grid of zeros draws nothing broken
- [x] Given the shared rules, then they run with only the `Intl` a phone has
- [x] Given both platforms' bundles, then they are at most 5,590,000 bytes, `bundle-limit.json` is unchanged and there is no new library

## Permissions

- [x] Given `analytics.view_all` in no business, then there is no Insights row in Look back, `/insights` and its pages ask nothing and say the person can't see it
- [x] Given `analytics.view_all` only in the second business, then Insights, New job and Call are about that one
- [x] Given a 403 or 404, then no number stays on screen and none comes back when the next read fails
- [x] Given another person signs in, then no number, name or month of the first shows
- [x] Given a tech with an employer, then My month and My week work as before, and Insights is not there

## Old lines this replaces

Only these change; every other test stays.

- `insights.test.ts`: `insightTiles`, the owner's This month, `insightsState`, `insightsQuery`, the "This month" link and its row in
  Look back. The month choices line stays
- `screens.test.ts`: the scan for tint, and for customers and hours, reads only the files and words of My month, My week and
  Compare ("When customers need you" is right on Insights). The line about the old tech part goes with the old screen
- `my-month.test.ts`, "Look back": expects the "Insights" row with its new line instead of "This month"
- `apps/mobile/src/i18n/index.test.ts`: exactly the key `insights.unassigned` may say "Unassigned", as the web's twin allows
- `remove-monthly-goal.test.ts`: only if its import moves; still no goal

## Out of scope

- **"See the jobs" on What got away** on the phone (a parent line): the API can, but the phone's Jobs tab reads no filter from
  another page. A new row
- **"Tap any bar or number to open the filtered job list"** (F9 and F10 in `product-spec.md`) on the phone: needs that same
  filter, so it goes in the same new row as "See the jobs"
- **The share button** (export): the phone has it in History, on the month's page. Bringing its queue, waiting and failed states
  here is a new row
- Unpaid and Estimates (B463), Customers who come back and Call again (B465)
- A business picker for owners of two, the same job card and areas of one tech on the phone (not in its picture), dark mode
