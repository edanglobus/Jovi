# Acceptance: Compare months on web (B190, W5c)

Sources: product spec F12 ("compare two periods") and F9 ("compare to last month"; top numbers
revenue, business profit, jobs, average per job, cancel rate); `reference/v0-acceptance.md`
"F9, F12" (the API counts revenue by close date in the business time zone and canceled only in
the cancel rate; the page shows its numbers). Design: `design/web/reports-and-payroll` Compare
periods (words, numbers) and This month (chips); states from
`design/web/07-reports-and-payroll-owner-and-dispatcher`. Logic in plain `.ts` tested in node;
the page with `renderToString`.

## Months (product spec F12 compare two periods)

- [ ] Given `/insights/compare?month=2026-11&with=2025-11`, when the page asks, then `getMonthInsights` gets the business id with month 2026-11 and with month 2025-11
- [ ] Given `/insights/compare` with no search, when the business's current month is 2026-12, then it compares December 2026 with December 2025
- [ ] Given a `with` that is not `yyyy-mm`, when the page reads the search, then B is A's same month last year; given a wrong `month`, A is the business's current month
- [ ] Given the business's current month 2026-12, when a month chip opens, then it offers December 2026 and the 23 months before it, newest first
- [ ] Given `monthChoices` with no count, when the phone and This month use it, then they still get 12 months
- [ ] Given the owner picks October 2026 in the B chip, when the URL changes, then `with` is 2026-10 and B's card reads "October 2026"
- [ ] Given A is November 2026 and B October 2026, when Same month last year is pressed, then `with` becomes 2025-11 and the chip shows pressed

## Cards and difference (design Compare periods)

- [ ] Given A revenue 1842000, profit 987000, 142 jobs, average 12972, cancel rate 420, when card A shows, then it reads "$18,420", "$9,870", "142", "$130", "4.2%" under "November 2026"
- [ ] Given B is A's same month last year, when the cards show, then A's subtitle reads "This year", B's "Last year" and the Difference subtitle "November 2026 vs 2025"
- [ ] Given B is October 2026 and A November 2026, when the cards show, then A and B have no subtitle and the Difference subtitle reads "November 2026 vs October 2026"
- [ ] Given B revenue 1295000, profit 661000, 104 jobs, average 12500, cancel rate 590, when the Difference shows, then it reads "+42%", "+49%", "+38", "+$5", "−1.7 pt", all as good news
- [ ] Given A's revenue lower than B's or A's cancel rate higher, when the Difference shows, then revenue reads with "−" as bad news and cancel rate with "+" as bad news
- [ ] Given the same value in both months, when the Difference shows, then it reads "Same"
- [ ] Given B's revenue 0, or a null average or cancel rate in either month, when the Difference shows, then that line reads "—"
- [ ] Given the This month change line and the Difference, when they show the same two months, then both come from one `difference` function (the B106 tile tests still pass)

## This month chips (design This month)

- [ ] Given This month shows November 2026, when the chips show, then "vs Oct" links to `/insights/compare?month=2026-11&with=2026-10` and "Compare…" to `/insights/compare?month=2026-11&with=2025-11`
- [ ] Given `/insights/compare`, when the sidebar shows, then Insights is marked

## States (design 07)

- [ ] Given either month is loading with nothing held, when the page shows, then three skeleton cards and "Calculating revenue…" show
- [ ] Given either month failed, when the page shows, then "Reports couldn't load" shows with Try again, and Try again asks both months again
- [ ] Given numbers were held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above them
- [ ] Given numbers were held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above them
- [ ] Given a month with no jobs, when its card shows, then it reads "$0" and "0" with "—" for average and cancel rate, not an empty state
- [ ] Given a very large amount, when a card shows, then the value stays on one line cut with "…"
- [ ] Given the `/insights/compare` route, when it renders, then it shows the compare page

## Permissions (display only; the API decides, 8.6)

- [ ] Given a person with `analytics.view_all` in two businesses, when the page opens, then both months are asked with the first business by id
- [ ] Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows and nothing is asked
- [ ] Given business A's months are shown, when the business in view changes to B, then A's numbers are not kept while B's load
- [ ] Given either month answers 403 or 404, when the page shows, then the held numbers no longer show and the error state shows
- [ ] Given the compare page, when it shows, then there is no Export to Excel button

## Out of scope

- Year view and the Full year chip, Export to Excel on Compare periods (needs-edan), ranges
  other than whole months, breakdowns. See `shape.md`
