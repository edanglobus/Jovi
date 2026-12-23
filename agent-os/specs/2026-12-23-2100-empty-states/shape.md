# Shape: empty states that look like the app

Edan on 2026-12-23: "display the calendar also that there isn't jobs right now", then "do the empty state of the
app better ... show like an empty state that it isn't just a message. think like a professional designer, and do it."

## The rule

**An empty page keeps its frame.** Title, toolbar, columns, days, axes and heads stay where they will be with data.
What changes is what sits inside, and that depends on why it is empty:

| Moment            | The page shows                                                                         |
| ----------------- | -------------------------------------------------------------------------------------- |
| Never had any     | The frame with a quiet outline of rows to come, what will be there, one next step      |
| Nothing right now | The real thing at zero: an open calendar, a row per tech, $0. A short line, no picture |
| No match          | The search, filters and heads, one line, Clear filters                                 |
| All done          | Good news: a check and one line, no button                                             |

- Never a made-up name, job or amount. An outline has bars, never words that look like data
- An outline does not move and fades out downward, so it never reads as loading. Hidden from screen readers
- One next step at most, and only if the person may do it. A button already on the page's title line is not repeated
- The mascot keeps his rules (spec 2026-12-23-1555-bax-character): one per screen, never beside amounts

## Part 1: web Calendar (B558)

- Day and Week always draw the grid: `CalendarEmpty`, which replaced it, is gone
- With no jobs and a time ahead to book, a slim note over the grid says "Nothing booked yet" and how to add a job.
  Only for a person with `job.create`. A past day or week needs no note: the line under the title says "No jobs."
- "This week" in the empty state is gone: Today in the toolbar does the same. New job is on the title line
- This replaces B504's "the page says so and offers the next step" for a week with no jobs. Its two tests change with it
- `EmptyNote` in `@jovi/ui/web`: icon, title, body. Not a floating card as in W2.6: that would cover the free times
