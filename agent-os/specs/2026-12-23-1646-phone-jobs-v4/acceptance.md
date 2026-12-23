# Acceptance: phone Jobs in the new look (B505)

Each line becomes one test with the same words. (P) = from the parent spec
`../2026-12-23-0651-calendar-customers/acceptance.md`, "Phone Jobs".

## The list

- [x] Given jobs that need the owner, when Jobs opens, then they are on top with their one button, then the rest of today (P)
- [x] Given groups of today, tomorrow, yesterday and other days, then each has its title and the API's count; with
      nothing in Needs you, today's is "Today"
- [x] Given a group that runs over two pages, when the next page is read, then it is still one group and no job shows twice
- [x] Given a job with no tech today and one on another day, then the lines say "3:00 PM, no tech yet" and
      "Dec 26, 3:00 PM, no tech yet"
- [x] Given a late job, then the line says "Carlos is 40 min late"; on the way before its start, it says how long on the way and not late
- [x] Given a job from an earlier day that is not closed, then the line says the day and who didn't close it
- [x] Given any other job, then the line says time, tech and status word, and the end says "Quote $130" when open,
      "$185" when done and nothing when canceled or with no price
- [x] Given a job without a customer name, then the title is the job type and number

## The one button

- [x] Given a job with no tech, when Assign is pressed, then "Who should take it?" opens for that job
- [x] Given a late or not closed job with the tech's phone, when Call is pressed, then the phone's own app opens; with
      no phone there is no button
- [x] Given two rows with Assign or Call, then each button is read with the job it is about
- [x] Given a row with a button, when its words are pressed, then the job opens as before

## Chips, search and filters

- [x] Given the In progress chip, when pressed, then only On the way and Arrived jobs show (P)
- [x] Given the Needs you chip, when pressed, then only jobs that need you are asked for; its count is the API's, and at 0 it has no number
- [x] Given a status picked in the sheet, when a chip is pressed, then that status goes and date, tech and payment stay
- [x] Given a chip on, when Show or a saved set is pressed, then the list has exactly the sheet's or the set's filters
- [x] Given a name, phone or address, when searched, then matching jobs of every day show (P)
- [x] Given saved filters, when the Filters chip is pressed, then the filter sheet and the saved sets work as before (P)
- [x] Given an iPhone, when Saved sets is pressed in the filter sheet, then it opens only after that sheet is gone
- [x] Given B373 is not built, when Jobs shows, then there is no Unpaid chip and no Mark paid (P)
- [x] Given an owner with nothing narrowed, then no totals line shows; with a search, chip or pick it does

## States

- [x] Given an empty list, then a search, chip or pick says "No jobs match" and Clear filters clears all of it; Needs you
      alone says "Nothing needs you right now"; nothing on says "No jobs yet"
- [x] Given the tab or the app comes back to the front, then the list is read again
- [x] Given a reload that failed, then the list stays; when the answer is 403 or 404, then no job stays on screen

## Permissions

- [x] Given a tech, when Jobs opens, then `searchJobs` is asked and never `searchJobsTable`, and there is no Needs you
      chip, no groups, no Assign and no Call
- [x] Given `job.view_all` in business A only, when business B shows, then the tech's list shows
- [x] Given `job.view_all` without `job.assign`, then no row has Assign

## Shared parts

- [x] Given the web's Jobs table, then it uses the shared page and group rules and its tests pass unchanged
- [x] Given `FilterChips`, then each chip is a button that says if it is on, at least 44 high, in one row that scrolls
- [x] Given `GroupCard` with a count, then the count is at the end of the band; without one nothing changes

## Out of scope

- Unpaid and Mark paid (B373), the calendar and its button (B506), Customers on Me (B507)
