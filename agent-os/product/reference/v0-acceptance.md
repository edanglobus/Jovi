# V0 acceptance criteria (English copy)

Source: Jovi Lite spec section 9.5 (https://claude.ai/artifact/FMVYZHByWXbLzJ483TDCV3), as of
2026-12-12. Internal features only, no external integrations. Customer email (F6, ADR
0020; SMS moved to V1) gets its own criteria later. Each line is written to become an automated test before code (TDD): copy the
lines into the feature's `agent-os/specs/<folder>/acceptance.md`.

## F18 Onboarding

- A new owner who finishes signup sees ready job types from the trade pack they chose.
- A tech who was not invited cannot join the business. An expired invite (7 days) is rejected
  with a clear message.

## F1 Create a job

- A job cannot be sent without phone, address and job type. A missing field is marked in place.
- Typing an existing customer's phone fills name and last address and shows the past job count.
- Phones are always stored as E.164; "(555) 123-4567" and "5551234567" are the same customer.
- If the phone already has an open job, a warning shows and the owner can still continue.
- Picking a job type adds its custom fields; a required custom field blocks sending.
- An unsent draft is saved and comes back after closing and reopening the app.

## F2 Offer and dispatch

- Before accepting, a tech sees only job type, city and urgency. Full address and phone never
  reach the device (checked in the API, not only on screen).
- When two techs accept in the same second, exactly one wins; the other gets "Job taken".
- Direct assign gives the job to the tech with no accept step.
- A job not taken within the set time alerts the owner.
- A disabled tech gets no offers and cannot accept.

## F3 Statuses

- Statuses move only in legal order (accepted, on the way, arrived, done, or canceled). An illegal
  jump is rejected by the server. One exception (B508, Edan #770): someone who sees every job can
  close it as done from accepted or on the way; no step is made up and no customer message goes out.
- Every change is recorded with time, user and location (if allowed).
- The owner sees the change on the board within 5 seconds without refresh.
- A job "on the way" for more than 60 minutes is marked stuck.

## F4 Close and split

- Job $200, parts $40 paid by the tech, tech percent 35%: tech gets $40 + $56 = $96, business
  gets $104.
- If the tech collected cash on that job, the tech owes the business $104. If the business
  collected by card, the business owes the tech $96.
- All amounts are cents. A leftover single cent goes to the business; the two shares always add
  up to the job amount.
- Job percent beats tech percent, which beats the business default.
- A job done by a person who owns the business has no split, whatever percent is set: all the money
  goes to the business, no balance moves, and the owner never owes the business for a job (Edan, 2026-12-25).
- Percents are whole numbers 0-100; 37.5% is rejected.
- On close the tech marks who received the money. Cash, check, Zelle and Venmo start as "paid to
  me", card starts as "paid to the business"; either can be switched by hand.
- Job $40, parts $50 paid by the tech, tech percent 35%: parts are paid back and the $10 loss is
  shared by the percent; the tech's part of the loss rounds toward zero, so a leftover cent of
  loss goes to the business. Before closing, the app asks "Are you sure? The parts cost more than the
  job." and closes only after the tech confirms.
- Closing as "Customer canceled" needs a reason and creates no money moves.
- A tech cannot change the amount after close. An owner change creates a new correction move and
  an audit log row.

## F5 Balance and settlement

- A tech's balance always equals the sum of their ledger moves since the last settlement.
- "Close week" creates a settlement, resets the balance and locks its jobs from change.
- A tech sees exactly the same balance and lines as the owner, and only their own.
- A ledger row cannot be edited or deleted, not even directly in the DB.

## F7, F11 Board and calendar

- The board shows Open now, Today and Closed by the business time zone, not the device's.
- In the calendar a scheduled job shows in the tech's column at the right time and length. A job
  not yet taken shows under Needs a tech.
- Assigning over an existing job shows an overlap warning.
- A tech gets a reminder 30 minutes before a scheduled job unless they turned the category off.

## F8, F10 Customer history, search, filters

- Searching 4 digits of a phone finds the customer. Part of a name or street finds results.
- Results show in under one second over 10,000 jobs.
- Combined filters (e.g. tech + cash + this month) return only jobs matching all of them.
- A tech's search never returns another tech's jobs.
- Customer address and phone are hidden from the tech as soon as the job closes (Edan, issue #206).

## F9, F12 Analytics, history, export

- Monthly revenue equals the sum of jobs closed that month in the business time zone. A job
  closed at 23:30 on the 31st counts in that month.
- Canceled jobs count in the cancel rate, not in revenue.
- A tech sees only their own numbers in analytics.
- The Excel file holds exactly the jobs in the filtered list, and its totals match the screen.
- An old settlement opens read-only.

## F15 Offline

- Closing a job with no network is saved locally and sent exactly once when the network is back,
  even if sending was retried several times.
- Trying to accept a new job with no network shows a clear message and is not recorded as accepted.

## F17 Notifications

- Turning a category off stops it at once. A job offer to a tech cannot be turned off.
- Every notification sent also shows in the notification center; tapping it opens the job.

## Security and permissions (all features)

- A user of business A never gets a row of business B, from any endpoint or any direct DB query
  with their token.
- Every row of the permission matrix (`product-spec.md` 8.6) is covered by a test, including the
  denied cases.
- Disabling a tech blocks that business at once; their sessions end only if they have no other
  active business (Edan, issue 52).
- Every amount change, cancel and period close shows in the audit log with before and after.
- The audit log names the changed columns of personal fields (phone, address, name) but keeps
  the marker "changed" instead of the value (ADR 0011). Amounts keep before and after.
- A tech in two businesses sees jobs of both in one list, can filter by business, and each action
  is checked against the business that owns the job. Balances show per business (ADR 0010).
