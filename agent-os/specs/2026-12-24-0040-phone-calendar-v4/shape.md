# Shape: phone calendar in the new look (B506)

Part 6 of `../2026-12-23-0651-calendar-customers/` (approved by Edan 2026-12-23). Pictures:
`design/v4/calendar-customers/phone-calendar.png` (Figma 405:7322), the button in `phone-jobs.png` (405:7184), no jobs:
`design/v4/empty-states/phone-calendar.png` (424:6555). The web's words and rules: `apps/web/src/features/calendar/blocks.ts`.

**No API, contract or table change.** `getCalendar` (B502) has the name, the lateness and canceled jobs, for up to 7 days.

## Way in

- A round calendar button at the end of the Jobs title row (`TabScreen titleAction`). The Customers button stays until B507
- It shows with `job.view_all` in any business, and opens `/calendar` on the business's today. "‹ Jobs" goes back
- The business at the start: the first by id with `job.view_all`, as Insights does

## More than one business (run lead, 2026-12-24)

Today's calendar shows every business under each other, so an owner of two must not lose one here.

- With `job.view_all` in two or more businesses, a row of `FilterChips` (the tech filter's component), one per business by id, is above
  the week strip. Its name is from `useBusinessNames`; not read yet, "Business 1". With one business there is no row
- Picking another reads that business's week and puts the tech filter on Everyone. The day stays; nobody picked a day: that business's today
- A picked business the person can no longer see all jobs in: the first again
- The row stays while a week loads, fails or is refused, so the other calendars are always one press away. It has no job, tech or customer
- This is only for this page. The app's own business picker is still B41

## The screen, top to bottom

0. **Business chips**, under the title, only with two or more businesses (above)
1. **Title** "Tuesday", then "December 22, 5 jobs", "1 job" or "no jobs". At its end two quiet arrows: a week back, a week ahead
2. **Week strip**, Monday to Sunday: "Tue", "22", and the count under it (nothing at 0). The day shown has a white
   box; today's number is blue. A press shows that day. Read aloud: "Tuesday, December 22, today, 5 jobs"
3. **Chips** (`FilterChips`): Everyone, then the API's techs in its order with their jobs of that day: "Dani 2", at 0 "Dani"
4. **The day as a list**: the start time beside a card per job, by start, and on today the now line

| Job              | Name     | Line                                                   | Card                                | End                                 |
| ---------------- | -------- | ------------------------------------------------------ | ----------------------------------- | ----------------------------------- |
| No tech          | Customer | "Car key, Needs a tech" (warning)                      | white, dashed warning line          | Assign, opens "Who should take it?" |
| Late             | the same | "On the way, 40 min late" (error)                      | white                               | the tech's `Avatar`                 |
| Long on the road | the same | "On the way for 1 h 5 min" (warning), before the start | white                               | the same                            |
| Other open       | the same | "Rekey, Accepted"                                      | white                               | the same                            |
| Done             | gray     | "Rekey, Done"                                          | the page's color, still with a line | the same                            |
| Canceled         | gray     | a red dot, then "Rekey, Canceled"                      | as Done                             | the same; none with no tech         |

- No customer name: the job type is the name, and the line has the address (when the API sends one) in its place
- A tap on a card opens what a tap on that job opens in Jobs (`jobRowRoute`); where that is nothing, the card is no button
- **Now line**: "2:10 PM" and a line, after the jobs that started and before the rest. It moves with each read (15 s)

## Rules

- **One read per week**: `getCalendar` from Monday, `days=7`, `includeCanceled=true`. Days and times follow the answer's
  `timeZone`, never the phone's. Another day of the week asks nothing new
- **Counts are the cards**: title, strip and list count the same jobs, canceled ones too, as on the web. With a tech
  picked all three are that tech's; the chips always count each tech's own
- **The picked tech stays** on another day or week. No longer in the answer: Everyone
- An arrow keeps the weekday, seven days away
- **Fresh**: read when the screen or app comes to the front and every 15 s while in front, as today; gone from memory with the screen
- **A refusal** (`isGoneCode`) is the query's answer, never its error, as in `jobs-read.ts`: no name stays, and it stops asking

## States

| State                   | Shows                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| First read, a new week  | Title, strip without counts, "Loading the calendar…"                                                       |
| Failed or offline       | Title and strip stay, today's words in a `StateCard`, Try again                                            |
| Failed over a held week | The week stays, with "Couldn't refresh. You're seeing the calendar from before."                           |
| Refused                 | "No access to the calendar", no strip, tech chips, names or button; the business chips stay                |
| A day with no jobs      | Strip and chips stay; a slim note "Nothing booked yet", "Press a free time to add a job there."; the hours |

- **The hours** are the 13 full hours from 8 AM to 8 PM. A press on one that has not started opens New job (`/new-job`) at that time, with the
  picked tech when the person has `job.assign` there. Needs `job.create`
- No `job.create`, or no time left that day: no note and no presses, only the hours. The title says "no jobs"
- A picked tech with no jobs that day gets the same: that tech's hours are free

## Where it lives

- `features/calendar`: `calendar.ts` keeps the key, titles and refresh, and gets the business and what is picked; `day-list.ts` (new, plain: strip, chips, rows, now line,
  hours, empty); `calendar-read.ts` (new: the read, a refusal, the state); `slot.ts` keeps only New job's values; `screens/CalendarScreen.tsx`;
  `components/` `CalendarButton`, `WeekStrip`, `TimeRow`, `JobCard`, `NowLine`, `EmptyDay`
- `app/calendar.tsx` renders the screen and gives it the way to open a job, as `app/customers/index.tsx` does: `features/calendar` can't
  import `features/search`, which reaches it again through New job (`no-circular`). `features/search` lets `jobRowRoute` out of its door and
  takes only `id`, `status` and `techId`
- `packages/ui` doesn't change (PR 873 is open there). From it: `TabPage`, `FilterChips`, `Avatar`, `Button`, `IconButton`, `StateCard`, `FormNote`,
  `GroupCard`, `EmptyRow`. The strip, card, now line and hours are this feature's own
- **Deleted**: `Block`, `BusinessCalendar`, `DayGrid`, `WeekGrid`, `HourGrid`, `SlotSheet`, `looks.ts`, their words and tests
- **The switch on Today**: PR 876 takes it out of `app/(tabs)/today.tsx` itself (`OwnerCalendars`, `TodaySwitch`, `TodayView`, `todayViews`); this PR never edits that file. Until
  that is on `pre-develop`, the door here keeps the four names, empty (`todayViews` gives `[]`), so Today has no switch whichever merges
  first. Second to merge deletes them
- App size: 5,600,000 bytes, not raised. Measured before and after; this should make it smaller

## Decisions (Autopilot default, small and reversible)

- **No tab bar here**, though the picture has one: every page opened from a tab goes over the tabs (Team, My month, Insights)
- **Two week arrows**, not in the picture: without them only this week could be seen, and today's calendar goes further
- **"AM" or "PM" small under the time**: the picture has "9:00" alone, but a lock job at 7:00 can be either
- **Blue means today, the box means the day shown**. The picture has both on one day, so it fits
- **The status word keeps its capital** ("Rekey, Accepted"), as in Jobs (B481, B505)
- **Avatar on a late job, no Call**, as in the picture. Its page has Call
- **A free hour opens New job at once**, as on the web. The small sheet between them goes; New job shows the time
- **No free times on a day with jobs**: the list has none in the picture. New job from "+" picks any time
- **Names** as the business sees them, whole; an erased tech is "Removed person"

## Out of scope

The app's business picker (B41), Customers on Me (B507), my schedule (B354), Today (B352), the new job "+" on this page, month view, drag to move.
