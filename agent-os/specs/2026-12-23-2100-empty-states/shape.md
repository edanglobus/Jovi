# Shape: empty states that look like the app

Edan on 2026-12-23: "display the calendar also that there isn't jobs right now", then "do the empty state of the
app better ... show like an empty state that it isn't just a message. think like a professional designer, and do it."

## The rule

**An empty page keeps its frame.** Title, toolbar, columns, days, axes and heads stay where they will be with data.
What changes is what sits inside, and that depends on why it is empty:

| Moment            | The page shows                                                                         |
| ----------------- | -------------------------------------------------------------------------------------- |
| Never had any     | The frame. Its first row says what goes there, with one next step; outline rows below  |
| Nothing right now | The real thing at zero: an open calendar, a row per tech, $0. A short line, no picture |
| No match          | The search, filters and heads, one line, Clear filters                                 |
| All done          | Good news: a check and one line, no button                                             |

- Never a made-up name, job or amount. An outline has bars, never words that look like data
- An outline does not move and fades out downward, so it never reads as loading. Hidden from screen readers
- One next step at most, and only if the person may do it. It sits in the first row, where the eye is, also when the
  title line has the same button. The calendar has none: its free times are the button
- The mascot keeps his rules (spec 2026-12-23-1555-bax-character): one per screen, never beside amounts

## Part 1: web Calendar (B558)

- Day and Week always draw the grid: `CalendarEmpty`, which replaced it, is gone
- With no jobs and a time ahead to book, a slim note over the grid says "Nothing booked yet" and how to add a job.
  Only for a person with `job.create`. A past day or week needs no note: the line under the title says "No jobs."
- "This week" in the empty state is gone: Today in the toolbar does the same. New job is on the title line
- This replaces B504's "the page says so and offers the next step" for a week with no jobs. Its two tests change with it
- `EmptyNote` in `@jovi/ui/web`: icon, title, body. Not a floating card as in W2.6: that would cover the free times

## Part 2: web screens (B559, B560)

Design: `design/v4/empty-states`. Two shared parts in `@jovi/ui/web`: `EmptyRow` (dashed circle, title, one line, one
button) and `OutlineRows`. `DataTable` draws both under its own heads, so no page builds its own.

- Today always draws its body, also for a new owner. The four numbers are zero, Needs you is caught up, Your techs says
  who is free, and the schedule shows the hours. The two new owner pages that replaced it ("No jobs yet", "Nothing
  scheduled today") are gone, and with them the rule of B286 and B330 that Today hides: the way to the first job is the
  schedule's first row. Get started stays on top (B545)
- Jobs, Customers, Money, Team: the table's heads, `EmptyRow`, outline rows. The mascot sleeps on Jobs only
- No match: the heads and filters stay, "No jobs match", and one button that clears search and filters
- Insights: $0 kept so far, ten steps until the page can compare, an outline of each card to come. Below ten closed jobs only

## Part 3: phone (B561, and the rows of screens not built yet)

- B561: Jobs and Money, which are already v4. Jobs starts from the mascot screen of B541
- Today (B352), calendar (B506), customers (B507), Insights (B461) and notifications (B354) take their empty state from
  the design when they are built, so no old screen is polished and then thrown away
