# Acceptance: unpaid money by age, and estimates that became jobs (B463)

Each line becomes one test with the same words, but the "Real browser" line, checked by hand. "(parent)" is a line of `2026-12-22-2030-insights-v4`.

## Unpaid

- [x] Given unpaid invoices, then up to 7, 8 to 30 and over 30 days add up to the unpaid total, to the cent (parent)
- [x] Given an invoice that was replaced or paid, then it is not unpaid (parent)
- [x] Given a draft invoice, then it is not unpaid
- [x] Given a paid mark that was undone, then the invoice is unpaid again, by the day it was sent
- [x] Given invoices sent 7, 8, 30 and 31 days ago, then they are in up to 7, 8 to 30, 8 to 30 and over 30
- [x] Given an invoice sent at 11 PM in the business time zone, then its age counts from that day, not the UTC day
- [x] Given a new version of an unpaid invoice was sent, then only the new one counts, by the day it was sent
- [x] Given unpaid invoices, then the total is the same as the Jobs table's unpaid total
- [x] Given nothing is unpaid, then every age has 0 and the title is `nothing_unpaid`
- [x] Given money unpaid but none over 30 days, then the title has `olderCents` 0

## Estimates

- [x] Given the last 10 sent estimates, then approved, waiting and declined add up to 10; with fewer, to all of them (parent)
- [x] Given a draft estimate, then it is not counted (parent)
- [x] Given 11 sent estimates, then the one sent longest ago is not counted
- [x] Given a job whose estimate was sent in 3 versions, then it counts once, with the newest sent version's total
- [x] Given a sent estimate with a newer draft, then the sent one counts
- [x] Given an estimate past its valid until date on an open job, then it is waiting
- [x] Given an estimate with no answer, then it became a job when the job is done and is declined when the job was canceled
- [x] Given an estimate with no answer on a job canceled as "Made by mistake", then it is not counted
- [x] Given an approved estimate on a canceled job, then it is still approved
- [x] Given a declined estimate on an open job, then it is declined; on a done job, then it is still declined
- [x] Given an estimate approved or declined by hand that was never sent, then it is not counted
- [x] Given a sent estimate whose new version was approved by hand without a send, then it counts once, approved, by the day of the last send
- [x] Given no sent estimate, then every result has 0 and the title is `no_estimates`

## Permissions and privacy

- [x] Given a person without `analytics.view_all`, then the answer is 403 `permission_denied`, also when they lost it after the token was issued
- [x] Given a person who is not in the business, or was removed after the token, then the answer is 404 `not_found`
- [x] Given an owner of two businesses, when they ask for one, then no money or estimate of the other is in it
- [x] Given any answer, then it has no id, name, phone, email or address
- [x] Given a plain member of one business who owns another, then only the one they own answers
- [x] Given a wrong businessId, then the answer is 400 `validation_failed`
- [x] Given the database, then only `jovi_api` can run `analytics.money_to_act_on`, and no role can run the two doors

## The module

- [x] Given `pnpm boundaries`, then nothing imports the analytics module except through its `index.ts` (parent)
- [x] Given another module's schema, then analytics functions call its definer functions and read none of its tables (parent)

## Web Insights

- [x] Given $1,240 unpaid with $420 over 30 days, then the card says "$1,240 is waiting, $420 for over a month" and has a row per age with its count and money
- [x] Given money unpaid but none over 30 days, then the card says only "$820 is waiting"
- [x] Given nothing unpaid, then the card says "Nobody owes you money", with no bar, rows or button
- [x] Given 6 of the last 10 estimates approved, then the card says "6 of your last 10 became jobs", with ten squares and a row per result with its count and money
- [x] Given one sent estimate, then the card says "Your one estimate became a job", "is waiting" or "was declined"
- [x] Given no sent estimate, then the card says "No estimates sent yet", with no squares or rows
- [x] Given either card, then each value can be read as text, with a screen reader and without color (parent)
- [x] Given the owner presses "See unpaid jobs", then Jobs opens on its Unpaid view
- [x] Given Jobs shows another business, or the person has no `job.close` in this one, then there is no "See unpaid jobs"
- [x] Given the Estimates card, then it has no button (superseded by B594: "Follow up on N")
- [x] Given an earlier month, then the cards still show today's numbers and say so
- [x] Given fewer than 10 jobs ever, or one tech's page, then the cards don't show and are not asked for
- [x] Given the read fails, then a card says it couldn't load with Try again, and the rest of Insights stays
- [x] Given another business is picked, then the first one's money never shows under it
- [x] Real browser at 393 px: nothing scrolls sideways (parent)

## Jobs from a link

- [x] Given `/jobs?view=unpaid`, then the table asks for unpaid jobs only and Unpaid is the picked view
- [x] Given it is open, when another view is picked, filters are cleared or the business changes, then the URL is `/jobs` and Unpaid is no longer asked
- [x] Given `/jobs?view=other`, then it is the plain list
- [x] Given a month drill link, then it works as before

Out of scope: see `shape.md`.
