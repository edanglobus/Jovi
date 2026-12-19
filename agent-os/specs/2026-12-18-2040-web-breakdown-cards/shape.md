# Shape: Web monthly breakdown cards (B247)

## Scope

Backlog row B247: "Web monthly breakdown cards: payment method, lead source, weekday, hour (B192,
#283; design 2026-12-18)". B192 (`2026-12-15-1200-more-breakdowns`) made the API answer
`byPaymentMethod`, `byLeadSource`, `byWeekday` and `byHour` on `getMonthBreakdowns`, and left the
web cards out until a design existed. Edan on #283 (2026-12-18): "the new breakdown cards stay
API-only until a design is in Figma". That design is now approved:
`design/web/new-team-actions-job-money-insights-and-log-in-web` "Insights · This month ·
Breakdowns" (Figma `212:10779`, approved 2026-12-18): "Four cards under the highlights: payment
method, lead source, weekday and hour."

**Web only.** No route, contract, migration or table change: the B192 answer has every number the
cards need. Product spec F9 ("Breakdowns: by ... payment method, lead source, day and hour"),
8.6 and v0-acceptance F9 (a tech sees only their own numbers) are already kept by the API.

## The four cards (design `212:10779`)

Same `BreakdownCard` shell as B191 (title, subtitle, body), two per row in `cardsRow`.

- **By payment method**: subtitle "Cash was 61% of payments" from the top line. One row per
  `byPaymentMethod` line in the API's order: "Cash · 61%" on the left, "$11,240" on the right, a
  bar under it. Method word from `jobs.payment.*`; the null line is "Not set"
- **By lead source**: subtitle "Google brought the most money" from the top line. One row per
  `byLeadSource` line in API order: name left, amount right, bar under. Words from
  `jobs.detail.source.*`; the null line is "Not set"
- **By weekday**: subtitle "Saturday paid the most". Seven columns Mon to Sun (design order; the
  API's weekday 0 is Sunday), bar height by revenue against the highest, the highest in accent
  and the rest soft grey, short day name under each
- **By hour**: subtitle "Most jobs start 9 to 11 AM". One column per hour, label "8a", "12p",
  "7p", bar height by jobs done, the busiest hour in accent

## Numbers on the web (no money math; words, sizes and shares only)

- Bars: `size` against the highest in the list, as B191 (`breakdowns.ts`)
- Payment share: the line's revenue over the month's revenue (sum of the lines) as basis points
  half up, then whole percent half up (`percent`), the same two steps as the B192 highlight, so
  the top row and the "Cash was 61% of payments" highlight always show the same number
- Subtitles name the top item only when its revenue (jobs for hour) is above 0; else no subtitle
  and no accent bar. Payment and lead source subtitles skip the null ("Not set") line: no
  "Not set was 61% of payments"; with money only on null, no subtitle. Ties: the first in the order shown (API order for lists, Mon to Sun, earliest
  hour)
- Hour window: the busiest two hours side by side by jobs done (ties earliest), worded "9 to 11
  AM", "11 AM to 1 PM", "10 PM to 12 AM". Windows start at 0 to 22 and stay within the day (11 PM
  is not paired with the next midnight, which is another day's hour)

## Decisions (autopilot, small and reversible)

- **Where the cards go**: after the three B191 cards (trend, job type, technician), payment and
  lead source in one row, weekday and hour in the next. The new design frame shows only the four
  new cards under the highlights; keeping the B191 cards first changes nothing already shipped
- **Bar lengths**: the design mock draws every row bar the same length; we size them against the
  highest line, like the B191 job type card in the same design family
- **Hours shown**: the design shows 8a to 7p. We show 8a to 7p, widened to the earliest and latest
  hour that has a job, so every job of the month has a bar (lists still add up to the tiles)
- **Weekday by revenue, hour by jobs**: the design's subtitles say "paid the most" and "Most jobs
  start", so each card measures what its subtitle says
- **Hover title** on weekday and hour bars ("Sat · $4,210 · 12 jobs"), since the columns show no
  amounts; nothing else is interactive
- **States**: the four cards follow the B191 cards' view (`breakdownsView`): nothing while the
  month is empty, the same loading skeletons and failed line (no new state frames in the design)
- **Long content**: names and amounts on one line, cut with "…" (07 Long content, `oneLine`)

## Out of scope

- **Click a bar to open those jobs** (design note, F9/F10): the jobs list has no lead source,
  weekday or hour filter, and the jobs feature is in flight in another item (B227). Same as B191
  and B192 (issue #183 left it out). Candidate row: "Click a This month bar or highlight to open
  the filtered jobs (F9, F10; from B247)"
- **City or area** card: waits for structured addresses (B62, B242), Edan #283
- The "9 offers waited over 5 minutes" highlight (response times), Export to Excel of the
  breakdowns, Compare, Full year, phone breakdowns
- Any change to the B191 cards, the highlights row or the API
