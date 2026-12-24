# Acceptance: customers who come back, on the web (B465, web half)

Each line becomes one test with the same words, but the "Real browser" lines, checked by hand. Where a line comes
from: (parent) `2026-12-22-2030-insights-v4`, (picture) its approved pictures, (B464) the rules of the API slice
under that parent, (states) the parent's "go with the system standards": `design.md` and `web/app.md`.

## The card on Insights

- [x] Given 20 of 87 done jobs from past customers, then the card says "20 of 87 jobs came from past customers" (picture)
- [x] Given 6 customers to call again, then the card names the first 3 in the API's order, each with "4 jobs, last in August" (picture)
- [x] Given the owner presses "See who comes back", then the page opens on the month Insights shows (parent: one button to the list it counts)
- [x] Given nobody to call again, then the card has its title and button and no rows (states)
- [x] Given a month with no done job, then the card says "No jobs done to compare" (B464)
- [x] Given an earlier month, then the title is that month's and the names are under "To call again today" (B464: the list is as of today)
- [x] Given fewer than 10 jobs ever, or one tech's page, then the card doesn't show and nothing is asked for it (parent)
- [x] Given its reads are not back yet, then one gray box is in its place and the rest of Insights shows (states)
- [x] Given either read fails, then the card says "Customers who come back couldn't load" with Try again, which asks again what failed, and the rest of Insights stays (states)

## The page: numbers

- [x] Given the page, then the first card is what was kept from past customers, and only it is tinted (parent)
- [x] Given a running month with 2 priced booked jobs and 1 without a price, then the line says "20 of 87 jobs, and 3 more booked by December 31" (picture, B464)
- [x] Given a finished month, or no booked job, then the line says only "20 of 87 jobs" (B464)
- [x] Given kept money below 0, then it shows with a minus (B464)
- [x] Given 2299 basis points and `same`, then the title says "23 of 100 jobs are from past customers, same as November"; `more` and `fewer` say "more than" and "fewer than"; null says no month (picture, B464)
- [x] Given six months, then each has a column with its came back and new jobs, and an empty month has none (picture)
- [x] Given December 22, then "Jobs from past customers" has "17 by Nov 22" under it; given a finished month, "17 in October"; with no month before, no line (parent: same day comparison)
- [x] Given averages of $212 and $221, then "Their average job" says $212 and "$221 for new customers"; with no job from past customers, "—" (picture, B464)
- [x] Given 43 of 193 first jobs, then "Came back in 2 months" says 22% and "43 of 193 first jobs"; with no first job, "—" and no line (picture, B464)
- [x] Given 6 to call again, then the number says 6 and "quiet for 3 months" (picture)

## The page: who and what

- [x] Given best customers, then up to 5 rows have name, jobs, last job's month and charged, in the API's order, and the title says "Hill Country Rentals used you 9 times" (picture)
- [x] Given the top customer has 2 jobs, then the title says "Not enough jobs to compare yet" and the rows stay (B464)
- [x] Given job types, then the title says "After Smart lock install, 35 of 100 customers come back" and each row has "7 of 20", 35% and a bar (picture)
- [x] Given techs, then the title says "Customers come back most after Carlos", an erased one is "Removed person" and jobs with no tech are "Unassigned" (picture, B464)
- [x] Given one tech did every first job, then the title says "Carlos is the only tech with jobs done" (B464)
- [x] Given nobody came back, then those two cards have their rows and no title that names a best one (parent: under 3 jobs is never named; B464)
- [x] Given December, then the note says "First jobs from July to September, and who came back within 2 months." (picture)
- [x] Given any chart, then each value can also be read as text, with a screen reader and without color (parent)
- [x] Given the page, then no time on job and no pay per hour shows (parent)

## Call again

- [x] Given Call on a customer to call again, then it is a `tel:` link with their number, read aloud with their name (parent: the dialer opens)
- [x] Given 6 to call again, then the card says "6 good customers went quiet" with 5 rows and "See all 6"; pressing it shows all 6 in the card (picture)
- [x] Given 5 or fewer, then all show and there is no "See all"; given 1, then "1 good customer went quiet" (picture)
- [x] Given 130, then the title says 130 and "See the first 100" shows 100 rows (B464: 100 at most, `total` counts all)
- [x] Given nobody, then the card says "No good customers went quiet" with no rows (states)
- [x] Given a last job in an earlier year, more than 12 months ago, then the row says its year too (picture, made clear)
- [x] Given a last job in the same month a year ago, then the row says its year, and a month later it doesn't (made clear in the build)
- [x] Given a customer saved without a name, then the row says "No name" and Call still works (B464)
- [x] Given a last job at 11 PM on August 31 in the business time zone, then the row says August (`money-and-time.md`)
- [x] Given an earlier month, then the list is still today's and the card and its number say "To call again today" (B464)

## Month and business

- [x] Given a month is picked, then the page, its URL and the way back to Insights are on that month (picture)
- [x] Given another business is picked, then the first one's numbers, names and month never show under it (parent: one business at a time)
- [x] Given a wrong month in the URL, then the current month shows (states)
- [x] Given a month to come in the URL, which the API refuses, then the current month shows, as for a wrong one (states)

## Permissions

- [x] Given a person without `customer.view`, then the call again list is not asked, the card on Insights has no names, and the page has no "To call again" or "Your best customers" card, but all other cards (parent, B464)
- [x] Given a person without `analytics.view_all`, then the page says "No access to insights", with no month menu, and asks nothing (parent)
- [x] Given `customer.view` in one business and `analytics.view_all` in another, then the list is not asked for either (parent: both, in the same business)
- [x] Given a read answers 403, 404 or no business after its names showed, then those names leave the screen (states)
- [x] Given the refusal is followed by a 500, then the names and phones stay away, on every page of Insights (B566)
- [x] Given one month is refused, then another month seen before does not show its held names (B566)
- [x] Given the current month is refused and the shown month fails in the same reload, then the shown month's names and numbers leave, and it is asked again once (B566)
- [x] Given Insights is refused after this page was seen, then back here a 500 does not show its held names (B566)
- [x] Given a tech who is not found, or a member who was removed, then a later 500 shows no held month of Insights or of another tech (B566; was "stay held": stricter, see `shape.md`)
- [x] Given a tech who is not found, then Insights is only read again and shows its numbers (B566)
- [x] Given the call again list is refused, then the best customers' held names leave too, also when their read then fails (B566)
- [x] Given a read that needs `analytics.view_all` is refused, then the call again list's held names and phones don't come back (B566)
- [x] Given Insights is refused, then the tech's held phone and balance don't show while they are asked again (B566)
- [x] Given one business is refused, then what is held of another business stays (B566)
- [x] Given some cards stay refused, then Insights is asked again and shows, and nothing is asked in a loop (B566)
- [x] Given the refused list may be seen again, then Try again and coming back to the page ask for it (B566)

## States

- [x] Given the page loads, then its header shows over the gray boxes (states)
- [x] Given the page's read fails, then the error shows with Try again (states)
- [x] Given only the call again list fails, then its card says "Customers to call again couldn't load" with Try again, and the rest stays (states)
- [x] Given a reload fails, or the browser is offline, then the numbers stay under a banner (states)
- [x] Given only the call again list fails on a reload, then its names stay under the banner, and Try again asks for it (states)
- [x] Given a month with no done job, then the page shows $0, its cards say so in words, and the call again list is still there (states, B464)
- [x] Given fewer than 10 jobs ever, then the page's address goes to Insights with its first jobs, and Back does not return here (parent: the jobs and no charts)

## Real browser

- [x] Real browser at 393 px and 900 px: cards stack, every Call can be pressed, nothing scrolls sideways, on Insights and on the page (parent)
- [x] Real browser, wide: both look like their pictures (parent)

Out of scope: see `shape.md`.
