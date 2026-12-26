# Acceptance: customers who come back, on the phone (B465, phone half)

Each line becomes one test with the same words, but "By hand". (P) = from `../2026-12-22-2030-insights-v4`, (picture) =
its approved pictures, (W) = as the web's line in `../2026-12-24-0730-web-customers-come-back`, (B593) = as the card's
line in `../2026-12-25-1946-phone-insights-cards`.

## The row on Insights

- [ ] Given 6 to call again and 20 of 87 done jobs from past customers, then the third row says "6 customers to call again" and "20 of 87 jobs came from past customers"; given 1, "1 customer to call again" (picture)
- [ ] Given nobody to call again, then the row says "Customers who come back" with the same line (W)
- [ ] Given a month with no job done, then the row's line is "No jobs done to compare" (W)
- [ ] Given an earlier month, then the row stands under "Today" with no line, as the line is that month's (B593)
- [ ] Given a press on the row, then Customers who come back opens on the month Insights shows (P)
- [ ] Given another month is picked, then the row's numbers are asked for that month, and the month before never shows under it
- [ ] Given both reads of the card are on their way, then it has one row, "Loading your numbers…"; given only this one is, then the money rows show and this row says it loads (B593)
- [ ] Given this read fails with nothing read, then the row says "Customers who come back couldn't load" with Try again, and the money rows stay (W)
- [ ] Given the money read fails, then this row stays and still opens its page
- [ ] Given an answer and then a failed read, then the row stays, with the card's line that the numbers are from before (B593)
- [ ] Given fewer than 10 jobs ever, one tech's page or one of the four parts, then the row doesn't show and nothing is asked for it (W)

## Customers who come back: numbers

- [ ] Given the page, then its cards stand in the picture's order, and only the first is tinted (picture)
- [ ] Given a running month with 2 priced booked jobs and 1 without a price, then the first card says "$2,393" and "20 of 87 jobs, and 3 more booked by December 31"; a finished month, or none booked, says only "20 of 87 jobs" (W)
- [ ] Given kept money below 0, then it shows with a minus (W)
- [ ] Given the chart's line, then each point is read aloud with its day and amount (B461)
- [ ] Given averages of $212 and $221, then "Average job" says $212 and "$221 for new"; with no job from past customers "—", and with no new one no line (picture, W)
- [ ] Given 43 of 193 first jobs, then "Back in 2 months" says 22% and "43 of 193"; with no first job "—" and no line (picture, W)
- [ ] Given 2299 basis points, then the title says "23 of 100 jobs are from past customers" with "same as", "more than" or "fewer than" November, or no month for null (W)
- [ ] Given six months, then each column has its came back and new jobs as numbers inside, and both are read aloud with the month (picture)
- [ ] Given a part too low for its number, then it has none, and the column's words still say it (W)

## Customers who come back: who and what

- [ ] Given job types, then the title says "After Smart lock install, 35 of 100 customers come back", each row has "7 of 20", 35% and a bar, and only the best bar is strong (picture)
- [ ] Given techs, then the title says "Customers come back most after Carlos", an erased one is "Removed person" and jobs with no tech are "Unassigned" (W)
- [ ] Given one tech did every first job, then the title says "Carlos is the only tech with jobs done" (W)
- [ ] Given nobody came back, then those two cards have their rows and no title that names a best one (W)
- [ ] Given best customers, then up to 5 rows have name, "9 jobs, last in December" and the amount charged, in the API's order, and the title says "Hill Country Rentals used you 9 times" (picture)
- [ ] Given the top customer has 2 jobs, then the title says "Not enough jobs to compare yet" and the rows stay (W)
- [ ] Given numbers that don't add up, then each still shows as sent: the phone counts no money

## Call again

- [ ] Given 6 to call again, then the card says "6 good customers went quiet", with the first 3 in the API's order and "See all 6", which opens Call again (picture)
- [ ] Given 3 or fewer, then all show with no "See all"; given 1, "1 good customer went quiet" (W)
- [ ] Given Call on a customer, on either page, then the phone's dialer opens with their number (P), and the button is read aloud with their name
- [ ] Given the dialer can't open, then the page says so
- [ ] Given the page Call again, then it has every customer of the answer and "A customer leaves this list when you book them a job." (picture)
- [ ] Given 130, then the card's link says "See the first 100", and the page has 100 rows and "The first 100 of 130" (W)
- [ ] Given nobody, then the card and the page say "No good customers went quiet", with no rows (W)
- [ ] Given a last job in the same month a year ago, then the row says its year, "last in August 2025"; 11 months ago it doesn't (W)
- [ ] Given a last job at 11 PM on August 31 in the business time zone, then the row says August (W)
- [ ] Given a customer saved without a name, then the row says "No name" and Call still works (W)
- [ ] Given an earlier month, then the card says "To call again today" and has today's list (W)
- [ ] Given the person called, booked a job and comes back to the app, then the list is read again (P: a booked job takes the customer off)

## Month and way back

- [ ] Given Insights on an earlier month, then the page is on that month and says it under its title
- [ ] Given a wrong month in the address, or one still to come, then the running month shows (W)
- [ ] Given either page, then its way back says "Insights" and opens Insights on the month it was on (picture)

## States

- [ ] Given the numbers are on their way, then the page says "Loading your numbers…" and shows no number
- [ ] Given the numbers fail with nothing read, then the page says so with Try again, which asks again
- [ ] Given only the list fails, then its card says "Customers to call again couldn't load" with Try again, and the rest stays (W)
- [ ] Given an answer and then a failed read of either, or no network, then the rows stay with a line that they are from before (W)
- [ ] Given a month with no done job, then the page shows $0, its cards say so in words, and the call again list is still there (W)
- [ ] Given fewer than 10 jobs ever, then Insights with its first jobs shows in the page's place (W)

## Permissions

- [ ] Given a person without `customer.view`, then the list is not asked, the row on Insights has no count of customers to call, and the page has no To call again or Your best customers, but all other cards (W)
- [ ] Given a person without `customer.view` who opens Call again by its address, then the page says "You can't see Insights here" and nothing is asked
- [ ] Given `analytics.view_all` in no business, then both pages say "You can't see Insights here" and nothing is asked (W)
- [ ] Given `customer.view` in one business and `analytics.view_all` in another, then the list is not asked for either (W)
- [ ] Given the numbers answer 403 or 404, then every number and name leaves the page, and the list's names and phones don't come back when the next read fails (W)
- [ ] Given the list answers 403 or 404, then its card and Your best customers leave, also when the numbers then fail, and the other cards stay (W)
- [ ] Given Call again open and its list refused, then the page has no name or phone, and none after a later failed read (W)
- [ ] Given the month on Insights or the money read is refused, then the card is gone with this row (B593)
- [ ] Given another person or business, then the first one's names, phones and money never show under it (W)

## Shared and size

- [ ] Given the words and rules both apps use, then they are in `insightTexts` and `returningCustomerWords`, and neither app has a second copy
- [ ] Given the web's Insights tests, then they pass unchanged
- [ ] By hand: both platforms' bundles stay under the limit, `bundle-limit.json` is unchanged, and the numbers are in `shape.md`
- [ ] By hand, at 393 beside the pictures and at 320 with large text: nothing is cut or scrolls sideways, and every Call can be pressed

## Old lines this changes

- `insights.test.ts`: "Given Insights, then no row or words about customers to call again show" becomes "Given Insights, then the four
  parts stay as they are, and customers to call again are in the card over them"
- `money-to-act-on.test.ts`: its fakes also answer `getReturningCustomers`, and "either row opens nothing" is about Unpaid and
  Estimates only. No line there gets weaker

Out of scope: see `shape.md`.
