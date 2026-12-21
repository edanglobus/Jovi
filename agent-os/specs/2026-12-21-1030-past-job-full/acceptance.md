# Acceptance: Past job in full on the phone (B316)

Each line becomes one test with the same words. Tests are written before code. API lines: route
tests with fakes (`job-money.routes.test.ts`) and real Postgres (`job-money.routes.db.test.ts`);
phone lines: pure TS (vitest) in `past-job.test.ts` and `search.test.ts`. Sources: product spec
1 (records), F3 (status changes saved with time), F4 (close and split), F12 (closed jobs, owner
sees all), v0-acceptance F4; designs 73:4165 and 268:9504.

## API: getJobMoney

- [ ] Given a done job of $150, parts $25 paid by the tech, cash, tech percent 35%, when the owner asks for its money, then the answer is 200 with amount 15000, `cash`, paid to `tech`, percent 35, the tech's and the business's names, parts by tech 2500, parts by business 0, tech cut 4375 and business cut 8125
- [ ] Given a done job with tech percent 40%, when the owner asks, then `businessPercent` is 60 (the API words both percents, the phone does no math)
- [ ] Given a done job of $200, parts $40 paid by the tech, tech percent 35%, when the owner asks, then the tech cut is 5600 and the business cut is 10400 (shares $96 and $104 less the tech's parts)
- [ ] Given a done job of $40, parts $50 paid by the tech, tech percent 35%, when the owner asks, then the tech cut is -350 and the business cut is -650 (the leftover cent of loss goes to the business)
- [ ] Given parts paid by both the tech and the business, when the owner asks, then each payer's parts are answered apart and each cut is its share less its own parts
- [ ] Given a done job with no parts, when the owner asks, then both parts totals are 0 and the two cuts add up to the amount
- [ ] Given a done job whose amount the owner corrected, when the owner asks, then the corrected amount and its new split are answered
- [ ] Given a done job paid by card, when the owner asks, then the answer has `card` and paid to `business`
- [ ] Given the tech of the job is no longer a member, when the owner asks, then `techName` is null and the money is still answered
- [ ] Given an open job (new to arrived), when the owner asks, then the answer is 409 `illegal_status_change`
- [ ] Given a customer canceled job, when the owner asks, then the answer is 409 `illegal_status_change`

## Phone: Past job Money card (owner)

- [ ] Given the $150 cash job above, when Past job shows, then the Money card reads "Money", "How the $150 was split", "Collected · cash $150.00", "Parts · paid by Dani -$25.00", "Dani's share (35%) $43.75" and "Bright Home's share (65%) $81.25"
- [ ] Given parts paid by the business, when the card shows, then the parts row reads "Parts · paid by Bright Home" with its total below zero
- [ ] Given parts paid by both, when the card shows, then there is one parts row per payer, the tech's first
- [ ] Given no parts, when the card shows, then there is no parts row
- [ ] Given each payment method (cash, card, check, Zelle, Venmo), when the card shows, then the collected row names it ("Collected · card")
- [ ] Given `techName` is null, when the card shows, then the rows read "Tech's share (35%)" and "Parts · paid by the tech"
- [ ] Given a loss job, when the card shows, then the shares read "-$3.50" and "-$6.50"
- [ ] Given the money call is loading, when Past job shows, then the Money card shows "Loading money" with no Try again
- [ ] Given the money call fails (503 or no network), when the card shows, then it reads "Money didn't load" with "Try again", and Try again asks the API again
- [ ] Given the money call fails, when Past job shows, then the header, close photo and timeline still show

## Phone: Past job Timeline card (owner)

- [ ] Given a job created by Avi from Google, accepted by Dani, on the way, arrived and closed, when Past job shows, then the Timeline card reads "Timeline", "Status changes" and the lines "Created by Avi · Google", "Accepted by Dani", "On the way", "Arrived" and "Closed", oldest first
- [ ] Given each line, when the card shows, then its time is in the business time zone ("2:36 PM"), with the day in front ("Nov 28, 2:36 PM") when it is not the close day
- [ ] Given a created line with no person or no lead source, when the card shows, then it reads "Created" or "Created by Avi" alone
- [ ] Given an accepted line whose person is not a member now, when the card shows, then it reads "Accepted"
- [ ] Given the job was offered, given back to Unassigned and accepted again, when the card shows, then the lines read "Offered", "Back to Unassigned" and "Accepted by Dani" in order
- [ ] Given the cards of Past job, when it shows, then the order is header, read-only note, Close photo, Money, Timeline

## Phone: Jobs list opens Past job

- [ ] Given the owner's Jobs list, when they tap a done job, then Past job opens for that job and business
- [ ] Given the owner's Jobs list, when they tap an open job, then Owner job opens, as before
- [ ] Given the owner's Jobs list, when they tap a canceled job, then nothing opens, as before
- [ ] Given a tech's Jobs list, when they tap their done job, then nothing opens
- [ ] Given a member with `job.view_all` but not `team.manage`, when they tap a done job, then Past job opens

## Permissions

- [ ] Given an owner of business A, when they ask for the money of a business B job, then the answer is 404 `not_found`
- [ ] Given a tech, when they ask for the money of their own done job, then the answer is 403 `permission_denied`
- [ ] Given a member whose `job.view_all` was turned off after the token was issued, when they ask, then the answer is 404 `not_found` (checked live)
- [ ] Given no such job, or a deleted job, when the owner asks, then the answer is 404 `not_found`
- [ ] Given no sign-in, when anyone asks, then the answer is 401 `not_signed_in`

## Out of scope

- The download button at the top right of Past job (73:4165): a receipt, a PDF or this job's
  Excel export is a product call (needs-edan #582). No button shows until then
- "Closed · receipt sent" on the timeline: whether the receipt email went out lives in
  messaging; the line reads "Closed". A later row
- The part lines by name and quantity (the design shows totals by payer)
- The "Photos" grid with "+" of 73:4165: B314's Close photo card replaces it (268:9504); no
  adding photos to a closed job
- A tech's own Past job (Month detail and Jobs list open nothing for techs, as before)
- The web drawer (it shows money and timeline already, B157 and B240)
- Correction history (old amount, who changed it); Past job shows the money as it stands
