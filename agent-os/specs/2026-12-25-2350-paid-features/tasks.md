# Tasks: paid features per business

Status: approved
Spec approved by: Edan, 2026-12-25 (screens, rules and ADR 0025)

1. **B677** Module `billing`: tables, the plans, everyone on Early access, `take` and `giveBack`, the list of free and paid integrations, the keys that are on for every member with the shared helper, `feature_off`, the commit scope `billing`. db-reviewer
2. **B678** Address search asks the check, and the hint when it is off, phone and web (after 1). The only real cost today. Done, PR #971
3. **B679** The switch and the number a day for everyone, with the email to `SUPPORT_EMAIL`, then to admins once 4 is done (after 1). Done, PR #985; the email to admins comes with 5
4. **B680** The 2-step code: a spike on a hosted project first (does a session made by the API, ADR 0015, reach `aal2` and keep it on refresh?),
   then the admin door in the API and the database. Security review. Spike done locally, it works: `2026-12-26-2140-admin-door`
5. **B681** Admin API: businesses, plans, switches, changes (after 3, 4), see `b681.md`. Two parts: 1 businesses, history and the change emails
   (PR #1070, enough for 6), 2 changing plans and the switches (B848, needed by 7, see `b848.md`). db-reviewer, security review
6. **B682** Admin web: 2-step code, Businesses, one business, edit a feature, History (after part 1 of 5)
7. **B683** Admin web: Plans, and Switches also on a phone (after part 2 of 5)
8. **B684** Emails to customers and photos on jobs counted, never stopped (after 1), see `b684.md`. db-reviewer
9. **B685** Owner: Plan on the web and the phone, locked and limit states, the 80% and 100% notices (after 2, 8)
10. **B686** "Tell Kevin you're on the way" when nothing was sent, phone and web. Useful before texts too: today a customer with no email gets nothing and nobody says so
11. **B687** Texts to customers ask the check, email when they can't (with B30, V1)
12. **B734** A number of address searches per person per day (after 2, 3), see `b734.md`. Added by the autopilot from `b678.md`; the number is Claude's default. db-reviewer, security review
13. **B852** The first change of each admin a day is told at once: 5 of the 10 emails a day are kept for these (after 5, before 6), see `b852.md`
14. **B853** The email about an admin change names its maker by id, and their old login email is told too (after 13), see `b853.md`. db-reviewer, security review

Until 6 is done, a change is made by hand with the same database functions, so history is kept.
Order: 1 to 3 before the pilot, 4 to 9 before the second business, 11 with SMS.
