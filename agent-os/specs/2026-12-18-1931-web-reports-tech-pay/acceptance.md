# Acceptance: Web Reports tech pay (B235)

Sources: Edan's decision on issue #220 (tech share from the percent split, no hours x rate);
product spec F4, F5, F9, F12, 8.6; `reference/v0-acceptance.md` F4 (split example, cents, shared
loss) and F9/F12 (business time zone, canceled not in revenue, the file matches the screen);
design `07-reports-and-payroll-owner-and-dispatcher` (payroll card, Total row, states). The API
decides every number; the web only shows it.

## Numbers (API, `getTechPay`)

- [ ] Given a done job of $200 with $40 parts paid by the tech at 35% closed this month, when tech pay is asked, then the tech's line reads jobsDone 1, revenueCents 20000, partsPaidBackCents 4000, shareCents 5600
- [ ] Given a tech with two done jobs and one canceled job in the month, when tech pay is asked, then their line counts the two done jobs only, and a tech with only canceled jobs has no line
- [ ] Given a done job of $40 with $50 parts paid by the tech at 35%, when tech pay is asked, then the tech's shareCents is -350 (the loss shared by the percent, F4)
- [ ] Given a job closed at 23:30 on the 31st in the business time zone, when that month's tech pay is asked, then the job counts in that month, not the next
- [ ] Given an owner correction changed a done job's amount, when tech pay is asked, then the line uses the corrected share
- [ ] Given three techs, when tech pay is asked, then lines are ordered share most first, then name, then tech id, and total holds the sums of the lines
- [ ] Given no month, when tech pay is asked, then the answer is the business's current month with its time zone
- [ ] Given a tech who was turned off, when tech pay of a month they worked is asked, then their line still shows, with name null when none is known
- [ ] Given a month with no done job, when tech pay is asked, then techs is empty and total is all 0

## Export (API, `exportTechPay`)

- [ ] Given a month with tech lines, when the export is asked, then the file has one sheet "Tech pay" with columns Technician, Jobs, Revenue, Parts paid back, Tech share, the same lines in the same order as `getTechPay`, and a last Total row equal to its total
- [ ] Given an export, when it is answered, then `techs` and `total` equal `getTechPay` for the same month, money cells are dollars with the money format, and one `export.run` audit row is written with the tech count and no names or amounts

## Web (`/insights`, payroll card)

- [ ] Given a tech pay answer, when the card shows, then it reads "Monthly technician payroll", the subtitle "December 2026 · Each tech's share from the percent split, after parts are paid back", and one row per tech: name, jobs, "$36,240.00", "$120.00", "$3,344.00"
- [ ] Given the answer's total, when the card shows, then a last Total row shows the total's numbers as answered (the web adds nothing)
- [ ] Given a share of -350 and a tech with no name, when the row shows, then it reads "−$3.50" and "Former tech"
- [ ] Given the owner picks another month, when the card loads, then `getTechPay` gets that month and the business id
- [ ] Given tech pay is loading, when the card shows, then skeleton rows show; given it failed, then "Tech pay couldn't load" with Try again shows, and Try again asks again
- [ ] Given a month with no tech line, when the card shows, then "No tech pay this month" shows and Export payroll is off
- [ ] Given month 2026-12, when Export payroll is pressed, then `exportTechPay` gets the business id and month 2026-12, the bytes download as "Jovi · Tech pay · Dec 2026.xlsx", and the banner reads "Downloaded tech pay · 4 techs · $13,549.00"
- [ ] Given an export is running, when the card shows, then the button reads "Exporting…" and is off; given it failed, then the "Export failed" banner shows with Try again, which asks again with the same month
- [ ] Given the browser is offline, when the card shows, then the held table stays and Export payroll is off
- [ ] Given a very long tech name or a large amount, when a row shows, then it stays on one line cut with "…"

## Permissions

- [ ] Given a tech (no `analytics.view_all`), when they ask `getTechPay`, then they get 403 `permission_denied`
- [ ] Given an owner of business A, when they ask `getTechPay` or `exportTechPay` for business B, then they get 404 and nothing of B
- [ ] Given business A and B with done jobs, when A's tech pay is asked, then no line or total holds B's jobs
- [ ] Given an owner whose `analytics.view_all` was removed after the token was issued, when they ask either route, then they get 403 `permission_denied` (checked live in the database)
- [ ] Given an owner whose `export.run` was removed after the token was issued, when they ask `exportTechPay`, then they get 403 `permission_denied` and no file (checked live in the database before the file is built)
- [ ] Given a person with `export.run` but not `analytics.view_all`, when they ask `exportTechPay`, then they get 403 and no file
- [ ] Given a person with `analytics.view_all` but not `export.run`, when the card shows, then Export payroll does not show
- [ ] Given A's tech pay is shown, when the business in view changes to B, then A's lines and A's export banner are gone

## Out of scope

- Hours, pay rates, a "Technician pay MTD" tile, technician and job type chips, custom date
  ranges, pay run and approval, disputes, payout history, tech share in the jobs export's
  `Per tech` sheet, a tech's own pay on web. See `shape.md`
