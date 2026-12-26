# Acceptance: customers who come back, on the phone (B465, phone half)

Each line becomes one test with the same words, but "By hand". (P) = from `../2026-12-22-2030-insights-v4`, (picture) =
its approved pictures, (W) = as the web's line in `../2026-12-24-0730-web-customers-come-back`, (B593) = as the card's
line in `../2026-12-25-1946-phone-insights-cards`.

## The row on Insights

- [x] Given 6 to call again and 20 of 87 done jobs from past customers, then the third row says "6 customers to call again" and "20 of 87 jobs came from past customers"; given 1, "1 customer to call again" (picture)
- [x] Given nobody to call again, then the row says "Customers who come back" with the same line (W)
- [x] Given a month with no job done, then the row's line is "No jobs done to compare" (W)
- [x] Given an earlier month, then the row stands under "Today" with no line, as the line is that month's (B593)
- [x] Given a press on the row, then Customers who come back opens on the month Insights shows (P)
- [x] Given another month is picked, then the row's numbers are asked for that month, and the month before never shows under it
- [x] Given both reads of the card are on their way, then it has one row, "Loading your numbers…"; given only this one is, then the money rows show and this row says it loads (B593)
- [x] Given only the money read is on its way, then the card has "Loading your numbers…" in its place with no number of it, and this row under it
- [x] Given this read fails with nothing read, then the row says "Customers who come back couldn't load" with Try again, and the money rows stay (W)
- [x] Given the money read fails, then this row stays and still opens its page
- [x] Given an answer and then a failed read, then the row stays, with the card's line that the numbers are from before (B593)
- [x] Given fewer than 10 jobs ever, one tech's page or one of the four parts, then the row doesn't show and nothing is asked for it (W)

## Customers who come back: numbers

- [x] Given the page, then its cards stand in the picture's order, and only the first is tinted (picture)
- [x] Given a running month with 2 priced booked jobs and 1 without a price, then the first card says "$2,393" and "20 of 87 jobs, and 3 more booked by December 31"; a finished month, or none booked, says only "20 of 87 jobs" (W)
- [x] Given kept money below 0, then it shows with a minus (W)
- [x] Given the chart's line, then each point is read aloud with its day and amount (B461)
- [x] Given averages of $212 and $221, then "Average job" says $212 and "$221 for new"; with no job from past customers "—", and with no new one no line (picture, W)
- [x] Given 43 of 193 first jobs, then "Back in 2 months" says 22% and "43 of 193"; with no first job "—" and no line (picture, W)
- [x] Given 2299 basis points, then the title says "23 of 100 jobs are from past customers" with "same as", "more than" or "fewer than" November, or no month for null (W)
- [x] Given six months, then each column has its came back and new jobs as numbers inside, and both are read aloud with the month (picture)
- [x] Given a part too low for its number, then it has none, and the column's words still say it (W)

## Customers who come back: who and what

- [x] Given job types, then the title says "After Smart lock install, 35 of 100 customers come back", each row has "7 of 20", 35% and a bar, and only the best bar is strong (picture)
- [x] Given techs, then the title says "Customers come back most after Carlos", an erased one is "Removed person" and jobs with no tech are "Unassigned" (W)
- [x] Given one tech did every first job, then the title says "Carlos is the only tech with jobs done" (W)
- [x] Given nobody came back, then those two cards have their rows and no title that names a best one (W)
- [x] Given best customers, then up to 5 rows have name, "9 jobs, last in December" and the amount charged, in the API's order, and the title says "Hill Country Rentals used you 9 times" (picture)
- [x] Given the top customer has 2 jobs, then the title says "Not enough jobs to compare yet" and the rows stay (W)
- [x] Given numbers that don't add up, then each still shows as sent: the phone counts no money

## Call again

- [x] Given 6 to call again, then the card says "6 good customers went quiet", with the first 3 in the API's order and "See all 6", which opens Call again (picture)
- [x] Given 3 or fewer, then all show with no "See all"; given 1, "1 good customer went quiet" (W)
- [x] Given Call on a customer, on either page, then the phone's dialer opens with their number (P), and the button is read aloud with their name
- [x] Given the dialer can't open, then the page says so
- [x] Given the page Call again, then it has every customer of the answer and "A customer leaves this list when you book them a job." (picture)
- [x] Given 130, then the card's link says "See the first 100", and the page has 100 rows and "The first 100 of 130" (W)
- [x] Given nobody, then the card and the page say "No good customers went quiet", with no rows (W)
- [x] Given a last job in the same month a year ago, then the row says its year, "last in August 2025"; 11 months ago it doesn't (W)
- [x] Given a last job at 11 PM on August 31 in the business time zone, then the row says August (W)
- [x] Given a customer saved without a name, then the row says "No name" and Call still works (W)
- [x] Given an earlier month, then the card says "To call again today" and has today's list (W)
- [x] Given the person called, booked a job and comes back to the app, then the list is read again (P: a booked job takes the customer off)

## Month and way back

- [x] Given Insights on an earlier month, then the page is on that month and says it under its title
- [x] Given a wrong month in the address, or one still to come, then the running month shows (W)
- [x] Given either page, then its way back says "Insights" and opens Insights on the month it was on (picture)

## States

- [x] Given the numbers are on their way, then the page says "Loading your numbers…" and shows no number
- [x] Given the numbers fail with nothing read, then the page says so with Try again, which asks again
- [x] Given only the list fails, then its card says "Customers to call again couldn't load" with Try again, and the rest stays (W)
- [x] Given an answer and then a failed read of either, or no network, then the rows stay with a line that they are from before (W)
- [x] Given a month with no done job, then the page shows $0, its cards say so in words, and the call again list is still there (W)
- [x] Given fewer than 10 jobs ever, then Insights with its first jobs shows in the page's place (W)

## Permissions

- [x] Given a person without `customer.view`, then the list is not asked, the row on Insights has no count of customers to call, and the page has no To call again or Your best customers, but all other cards (W)
- [x] Given a person without `customer.view` who opens Call again by its address, then the page says "You can't see Insights here" and nothing is asked
- [x] Given `analytics.view_all` in no business, then both pages say "You can't see Insights here" and nothing is asked (W)
- [x] Given `customer.view` in one business and `analytics.view_all` in another, then the list is not asked for either (W)
- [x] Given the numbers answer 403 or 404, then every number and name leaves the page, and the list's names and phones don't come back when the next read fails (W)
- [x] Given the list answers 403 or 404, then its card and Your best customers leave, also when the numbers then fail, and the other cards stay (W)
- [x] Given Call again open and its list refused, then the page has no name or phone, and none after a later failed read (W)
- [x] Given the page opened with what Insights held, then a refusal takes the names from both, also for a page opened later whose read fails
- [x] Given the list refused on either page over Insights, then no held month keeps the best customers, also for a page opened later with no network
- [x] Given the list refused while the numbers are on their way, then that answer brings no name, and the numbers are asked again
- [x] Given one month's numbers refused while another month's are on their way, then that answer brings no name or number back
- [x] Given the list refused and then failing, then fresh numbers have no line that they are from before
- [x] Given the list has no answer yet, then Your best customers waits for it
- [x] Given the month on Insights or the money read is refused, then the card is gone with this row (B593)
- [x] Given another person or business, then the first one's names, phones and money never show under it (W)

## Shared and size

- [x] Given the words and rules both apps use, then they are in `insightTexts` and `returningCustomerWords`, and neither app has a second copy
- [x] Given the web's Insights tests, then they pass unchanged
- [x] By hand: both platforms' bundles stay under the limit, `bundle-limit.json` is unchanged, and the numbers are in `shape.md`
- [ ] By hand, at 393 beside the pictures and at 320 with large text: nothing is cut or scrolls sideways, and every Call can be pressed

## Old lines this changes

- `insights.test.ts`: "Given Insights, then no row or words about customers to call again show" becomes "Given Insights, then the four
  parts stay as they are, and customers to call again are in the card over them"
- `money-to-act-on.test.ts`: its fakes also answer `getReturningCustomers`, and "either row opens nothing" is about Unpaid and
  Estimates only. No line there gets weaker

Out of scope: see `shape.md`.
